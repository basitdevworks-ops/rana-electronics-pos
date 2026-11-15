const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const crypto = require("node:crypto");
const { safeStorage } = require("electron");

const {
  app,
  dialog,
  shell,
} = require("electron");

const {
  initializeDatabase,
  closeDatabase,
  getDatabasePath,
} = require("../database/database.cjs");

const {
  verifyPassword,
} = require("../security/password.cjs");

const DRIVE_FOLDER_NAME =
  "Rana Electronics POS Backups";

const GOOGLE_SCOPE = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/drive.file",
].join(" ");

const DEFAULT_SETTINGS = Object.freeze({
  autoBackupEnabled: true,
  dailyTime: "22:00",
  retentionCount: 30,
  googleClientId: "",
  googleClientSecret: "",
  connectedEmail: "",
  driveFolderId: "",
  lastLocalBackupAt: "",
  lastLocalBackupPath: "",
  lastDriveBackupAt: "",
  lastDriveBackupName: "",
  lastAutomaticBackupDate: "",
  lastError: "",
});

let schedulerTimer = null;
let automaticBackupRunning = false;

function settingsPath() {
  return path.join(
    app.getPath("userData"),
    "rana-backup-settings.json",
  );
}

function tokenPath() {
  return path.join(
    app.getPath("userData"),
    "rana-google-drive-token.json",
  );
}

function automaticBackupFolder() {
  return path.join(
    app.getPath("documents"),
    "Rana Electronics Backups",
    "Automatic",
  );
}

function emergencyBackupFolder() {
  return path.join(
    app.getPath("documents"),
    "Rana Electronics Backups",
    "Emergency Before Restore",
  );
}

function readJson(filePath, fallback) {
  try {
    return JSON.parse(
      fs.readFileSync(filePath, "utf8"),
    );
  } catch {
    return fallback;
  }
}

function writeJson(filePath, value) {
  fs.mkdirSync(
    path.dirname(filePath),
    { recursive: true },
  );

  const temporaryPath =
    `${filePath}.temporary`;

  fs.writeFileSync(
    temporaryPath,
    JSON.stringify(value, null, 2),
    "utf8",
  );

  try {
    fs.rmSync(
      filePath,
      { force: true },
    );
  } catch {}

  fs.renameSync(
    temporaryPath,
    filePath,
  );
}

function readSettings() {
  return {
    ...DEFAULT_SETTINGS,
    ...readJson(
      settingsPath(),
      {},
    ),
  };
}

function writeSettings(changes = {}) {
  const next = {
    ...readSettings(),
    ...changes,
  };

  writeJson(settingsPath(), next);
  return next;
}

/* RANA_SBS_GOOGLE_HELPERS_START */
function loadOAuthConfig() {
  const candidates = [
    path.join(
      app.getPath("userData"),
      "google-oauth.json",
    ),
    path.join(
      __dirname,
      "..",
      "google-oauth.json",
    ),
    path.join(
      process.resourcesPath || "",
      "google-oauth.json",
    ),
  ];

  for (const candidate of candidates) {
    try {
      if (
        !candidate ||
        !fs.existsSync(candidate)
      ) {
        continue;
      }

      const config =
        readJson(candidate, {}) || {};

      const clientId =
        cleanText(
          config.client_id ||
            config.clientId,
        );

      const clientSecret =
        cleanText(
          config.client_secret ||
            config.clientSecret,
        );

      if (
        clientId &&
        clientSecret &&
        !clientId.includes("YOUR_") &&
        !clientSecret.includes("YOUR_")
      ) {
        return {
          ok: true,
          clientId,
          clientSecret,
          sourcePath: candidate,
        };
      }
    } catch {
      // Try the next built-in location.
    }
  }

  return {
    ok: false,
    message:
      "Google Drive application setup is unavailable.",
  };
}

function encryptTokenPayload(payload) {
  const serialized =
    JSON.stringify(payload);

  if (
    safeStorage?.isEncryptionAvailable?.()
  ) {
    return {
      encrypted: true,
      data:
        safeStorage
          .encryptString(serialized)
          .toString("base64"),
    };
  }

  return {
    encrypted: false,
    data:
      Buffer.from(
        serialized,
        "utf8",
      ).toString("base64"),
  };
}

function decryptTokenPayload(wrapper) {
  if (!wrapper?.data) {
    return null;
  }

  try {
    if (wrapper.encrypted) {
      if (
        !safeStorage
          ?.isEncryptionAvailable?.()
      ) {
        return null;
      }

      return JSON.parse(
        safeStorage.decryptString(
          Buffer.from(
            wrapper.data,
            "base64",
          ),
        ),
      );
    }

    return JSON.parse(
      Buffer.from(
        wrapper.data,
        "base64",
      ).toString("utf8"),
    );
  } catch {
    return null;
  }
}

function base64Url(buffer) {
  return buffer
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}
/* RANA_SBS_GOOGLE_HELPERS_END */

function readToken() {
  const stored =
    readJson(tokenPath(), null);

  if (
    stored?.refresh_token ||
    stored?.access_token
  ) {
    return stored;
  }

  return decryptTokenPayload(stored);
}

function writeToken(token) {
  writeJson(
    tokenPath(),
    encryptTokenPayload(token),
  );
}

function deleteToken() {
  try {
    fs.rmSync(tokenPath(), { force: true });
  } catch {
    // Best effort only.
  }
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function dateKey(value = new Date()) {
  return [
    value.getFullYear(),
    pad(value.getMonth() + 1),
    pad(value.getDate()),
  ].join("-");
}

function timestamp(value = new Date()) {
  return `${dateKey(value)}_${pad(value.getHours())}-${pad(value.getMinutes())}-${pad(value.getSeconds())}`;
}

function backupFileName(value = new Date()) {
  return `Rana_Electronics_Backup_${timestamp(value)}.db`;
}

function formatBytes(bytes) {
  const value = Number(bytes || 0);

  if (value < 1024) {
    return `${value} B`;
  }

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }

  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function cleanText(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function tableColumns(database, tableName) {
  try {
    return database.prepare(
      `PRAGMA table_info(${tableName})`,
    ).all();
  } catch {
    return [];
  }
}

function verifyAdminCredentials(payload = {}) {
  const username = cleanText(
    payload.adminUsername,
  );

  const password = String(
    payload.adminPassword || "",
  );

  if (!username || !password) {
    return {
      ok: false,
      message:
        "Enter the Admin username and password.",
    };
  }

  const database = initializeDatabase();
  const columns = tableColumns(
    database,
    "users",
  );

  if (!columns.length) {
    return {
      ok: false,
      message: "Users table is unavailable.",
    };
  }

  const columnNames = new Set(
    columns.map((column) => column.name),
  );

  const passwordColumn =
    columnNames.has("password_hash")
      ? "password_hash"
      : columnNames.has("password")
        ? "password"
        : "";

  if (!passwordColumn) {
    return {
      ok: false,
      message:
        "Admin password field is unavailable.",
    };
  }

  const roleColumn =
    columnNames.has("role")
      ? "role"
      : "";

  const activeColumn =
    columnNames.has("is_active")
      ? "is_active"
      : "";

  const fullNameColumn =
    columnNames.has("full_name")
      ? "full_name"
      : "username";

  const user = database.prepare(`
    SELECT
      id,
      username,
      ${passwordColumn} AS savedPassword,
      ${fullNameColumn} AS fullName
      ${roleColumn ? `, ${roleColumn} AS role` : ""}
      ${activeColumn ? `, ${activeColumn} AS isActive` : ""}
    FROM users
    WHERE username = ? COLLATE NOCASE
    LIMIT 1
  `).get(username);

  if (!user) {
    return {
      ok: false,
      message:
        "Admin username or password is incorrect.",
    };
  }

  if (
    activeColumn &&
    Number(user.isActive) !== 1
  ) {
    return {
      ok: false,
      message: "This Admin account is disabled.",
    };
  }

  if (roleColumn) {
    const role = String(
      user.role || "",
    ).toLowerCase();

    if (
      ![
        "admin",
        "administrator",
        "owner",
      ].includes(role)
    ) {
      return {
        ok: false,
        message:
          "Only the Admin can manage backups.",
      };
    }
  }

  const passwordMatches =
    verifyPassword(
      password,
      String(user.savedPassword || ""),
    );

  if (!passwordMatches) {
    return {
      ok: false,
      message:
        "Admin username or password is incorrect.",
    };
  }

  return {
    ok: true,
    username: user.username,
    fullName: user.fullName || user.username,
  };
}

function requireAdmin(payload) {
  const verification =
    verifyAdminCredentials(payload);

  if (!verification.ok) {
    throw new Error(verification.message);
  }

  return verification;
}

function isSqliteFile(filePath) {
  let descriptor;

  try {
    descriptor = fs.openSync(filePath, "r");
    const buffer = Buffer.alloc(16);
    fs.readSync(descriptor, buffer, 0, 16, 0);

    return buffer.toString(
      "utf8",
      0,
      15,
    ) === "SQLite format 3";
  } catch {
    return false;
  } finally {
    if (descriptor !== undefined) {
      try {
        fs.closeSync(descriptor);
      } catch {
        // Ignore close failure.
      }
    }
  }
}

async function createDatabaseBackup(destination) {
  const database = initializeDatabase();

  fs.mkdirSync(
    path.dirname(destination),
    { recursive: true },
  );

  try {
    fs.rmSync(destination, { force: true });
  } catch {
    // Destination normally does not exist.
  }

  await database.backup(destination);

  if (!isSqliteFile(destination)) {
    throw new Error(
      "The created backup is not a valid SQLite database.",
    );
  }

  const stats = fs.statSync(destination);

  return {
    filePath: destination,
    fileName: path.basename(destination),
    size: stats.size,
    sizeText: formatBytes(stats.size),
    createdAt: new Date().toISOString(),
  };
}

function pruneLocalBackups(retentionCount) {
  const folder = automaticBackupFolder();

  if (!fs.existsSync(folder)) {
    return;
  }

  const backups = fs.readdirSync(folder)
    .filter((name) =>
      /^Rana_Electronics_Backup_.*\.db$/i.test(name),
    )
    .map((name) => {
      const filePath = path.join(folder, name);
      const stats = fs.statSync(filePath);

      return {
        filePath,
        modifiedAt: stats.mtimeMs,
      };
    })
    .sort(
      (left, right) =>
        right.modifiedAt - left.modifiedAt,
    );

  for (
    const backup of backups.slice(
      Math.max(1, Number(retentionCount || 30)),
    )
  ) {
    try {
      fs.rmSync(backup.filePath, { force: true });
    } catch {
      // Retention cleanup is best effort.
    }
  }
}

function decodeIdTokenEmail(idToken) {
  try {
    const payload = idToken.split(".")[1];
    const normalized = payload
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const decoded = JSON.parse(
      Buffer.from(normalized, "base64").toString("utf8"),
    );

    return cleanText(decoded.email);
  } catch {
    return "";
  }
}

async function googleTokenRequest(parameters) {
  const response = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type":
          "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams(parameters),
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error_description ||
      data.error ||
      "Google authorization failed.",
    );
  }

  return data;
}

async function getAccessToken() {
  const oauthConfig =
    loadOAuthConfig();

  if (!oauthConfig.ok) {
    throw new Error(
      oauthConfig.message,
    );
  }

  const token = readToken();

  if (!token?.refresh_token) {
    throw new Error(
      "Google Drive account is not connected.",
    );
  }

  if (
    token.access_token &&
    Number(
      token.expiry_date || 0,
    ) >
      Date.now() + 60_000
  ) {
    return token.access_token;
  }

  const response = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type":
          "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id:
          oauthConfig.clientId,
        client_secret:
          oauthConfig.clientSecret,
        refresh_token:
          token.refresh_token,
        grant_type:
          "refresh_token",
      }),
    },
  );

  const data =
    await response.json();

  if (
    !response.ok ||
    !data.access_token
  ) {
    throw new Error(
      data.error_description ||
        data.error ||
        "Google Drive authorization expired. Reconnect the account.",
    );
  }

  const refreshed = {
    ...token,
    access_token:
      data.access_token,
    token_type:
      data.token_type ||
      token.token_type ||
      "Bearer",
    scope:
      data.scope ||
      token.scope,
    expiry_date:
      Date.now() +
      Number(
        data.expires_in || 3600,
      ) *
        1000,
  };

  writeToken(refreshed);

  return refreshed.access_token;
}

async function googleApi(
  url,
  options = {},
) {
  const accessToken = await getAccessToken();

  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...options.headers,
    },
  });

  if (!response.ok) {
    let details = "";

    try {
      const data = await response.json();
      details =
        data.error?.message ||
        data.error_description ||
        data.error ||
        "";
    } catch {
      details = await response.text();
    }

    throw new Error(
      details ||
      `Google Drive request failed (${response.status}).`,
    );
  }

  return response;
}

async function ensureDriveFolder() {
  const settings = readSettings();

  if (settings.driveFolderId) {
    try {
      const response = await googleApi(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(settings.driveFolderId)}?fields=id,name,trashed`,
      );

      const folder = await response.json();

      if (!folder.trashed) {
        return settings.driveFolderId;
      }
    } catch {
      // Search or create a new folder below.
    }
  }

  const query = [
    `name='${DRIVE_FOLDER_NAME.replace(/'/g, "\\'")}'`,
    "mimeType='application/vnd.google-apps.folder'",
    "trashed=false",
  ].join(" and ");

  const listResponse = await googleApi(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&spaces=drive&fields=files(id,name)&pageSize=10`,
  );

  const list = await listResponse.json();
  let folderId = list.files?.[0]?.id || "";

  if (!folderId) {
    const createResponse = await googleApi(
      "https://www.googleapis.com/drive/v3/files?fields=id,name",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: DRIVE_FOLDER_NAME,
          mimeType:
            "application/vnd.google-apps.folder",
        }),
      },
    );

    const created = await createResponse.json();
    folderId = created.id;
  }

  writeSettings({ driveFolderId: folderId });
  return folderId;
}

async function uploadBackupToDrive(backup) {
  const folderId = await ensureDriveFolder();
  const fileBuffer = fs.readFileSync(
    backup.filePath,
  );

  const form = new FormData();

  form.append(
    "metadata",
    new Blob(
      [
        JSON.stringify({
          name: backup.fileName,
          parents: [folderId],
          description:
            "Automatic database backup created by Rana Electronics POS.",
        }),
      ],
      { type: "application/json" },
    ),
  );

  form.append(
    "file",
    new Blob(
      [fileBuffer],
      { type: "application/x-sqlite3" },
    ),
    backup.fileName,
  );

  const response = await googleApi(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime",
    {
      method: "POST",
      body: form,
    },
  );

  const uploaded = await response.json();

  writeSettings({
    lastDriveBackupAt:
      uploaded.createdTime ||
      new Date().toISOString(),
    lastDriveBackupName:
      uploaded.name || backup.fileName,
    lastError: "",
  });

  await pruneDriveBackups();
  return uploaded;
}

async function listDriveBackupsInternal() {
  const folderId = await ensureDriveFolder();
  const query =
    `'${folderId}' in parents and trashed=false`;

  const response = await googleApi(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&spaces=drive&orderBy=createdTime%20desc&fields=files(id,name,size,createdTime,modifiedTime)&pageSize=100`,
  );

  const data = await response.json();

  return (data.files || []).map((file) => ({
    id: file.id,
    name: file.name,
    size: Number(file.size || 0),
    sizeText: formatBytes(file.size),
    createdAt: file.createdTime,
    modifiedAt: file.modifiedTime,
  }));
}

async function pruneDriveBackups() {
  const settings = readSettings();
  const retention = Math.max(
    1,
    Number(settings.retentionCount || 30),
  );

  const backups =
    await listDriveBackupsInternal();

  for (const backup of backups.slice(retention)) {
    try {
      await googleApi(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(backup.id)}`,
        { method: "DELETE" },
      );
    } catch {
      // Retention cleanup is best effort.
    }
  }
}

async function downloadDriveBackup(fileId) {
  const response = await googleApi(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
  );

  return Buffer.from(
    await response.arrayBuffer(),
  );
}

async function requestGoogleAuthorization() {
  const oauthConfig =
    loadOAuthConfig();

  if (!oauthConfig.ok) {
    throw new Error(
      oauthConfig.message,
    );
  }

  const codeVerifier =
    base64Url(
      crypto.randomBytes(64),
    );

  const codeChallenge =
    base64Url(
      crypto
        .createHash("sha256")
        .update(codeVerifier)
        .digest(),
    );

  const state =
    base64Url(
      crypto.randomBytes(24),
    );

  const authorizationResult =
    await new Promise(
      (resolve, reject) => {
        let settled = false;

        const server =
          http.createServer(
            async (
              request,
              response,
            ) => {
              try {
                const incomingUrl =
                  new URL(
                    request.url,
                    "http://127.0.0.1",
                  );

                if (
                  incomingUrl.pathname !==
                  "/oauth2callback"
                ) {
                  response.writeHead(
                    404,
                    {
                      "Content-Type":
                        "text/plain",
                    },
                  );

                  response.end(
                    "Not found",
                  );

                  return;
                }

                const returnedState =
                  incomingUrl
                    .searchParams
                    .get("state");

                const code =
                  incomingUrl
                    .searchParams
                    .get("code");

                const oauthError =
                  incomingUrl
                    .searchParams
                    .get("error");

                if (
                  returnedState !== state
                ) {
                  throw new Error(
                    "Google sign-in state validation failed.",
                  );
                }

                if (oauthError) {
                  throw new Error(
                    `Google sign-in failed: ${oauthError}`,
                  );
                }

                if (!code) {
                  throw new Error(
                    "Google authorization code was not returned.",
                  );
                }

                response.writeHead(
                  200,
                  {
                    "Content-Type":
                      "text/html; charset=utf-8",
                  },
                );

                response.end(`
                  <!doctype html>
                  <html>
                    <head>
                      <meta charset="utf-8">
                      <title>Google Drive Connected</title>
                    </head>
                    <body style="font-family:Arial;padding:32px;text-align:center">
                      <h2>Google Drive connected successfully.</h2>
                      <p>You can close this browser window and return to Rana Electronics POS.</p>
                    </body>
                  </html>
                `);

                settled = true;

                server.close();

                resolve({
                  code,
                  redirectUri:
                    server.__redirectUri,
                });
              } catch (error) {
                try {
                  response.writeHead(
                    400,
                    {
                      "Content-Type":
                        "text/plain; charset=utf-8",
                    },
                  );

                  response.end(
                    error?.message ||
                      "Google sign-in failed.",
                  );
                } catch {
                  // Browser response is best effort.
                }

                if (!settled) {
                  settled = true;
                  server.close();
                  reject(error);
                }
              }
            },
          );

        server.on(
          "error",
          (error) => {
            if (!settled) {
              settled = true;
              reject(error);
            }
          },
        );

        server.listen(
          0,
          "127.0.0.1",
          async () => {
            const address =
              server.address();

            const redirectUri =
              `http://127.0.0.1:${address.port}/oauth2callback`;

            server.__redirectUri =
              redirectUri;

            const params =
              new URLSearchParams({
                client_id:
                  oauthConfig.clientId,
                redirect_uri:
                  redirectUri,
                response_type:
                  "code",
                scope:
                  GOOGLE_SCOPE,
                access_type:
                  "offline",
                prompt:
                  "consent select_account",
                include_granted_scopes:
                  "true",
                state,
                code_challenge:
                  codeChallenge,
                code_challenge_method:
                  "S256",
              });

            try {
              await shell.openExternal(
                `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
              );
            } catch (error) {
              if (!settled) {
                settled = true;
                server.close();
                reject(error);
              }
            }
          },
        );

        setTimeout(
          () => {
            if (settled) {
              return;
            }

            settled = true;
            server.close();

            reject(
              new Error(
                "Google sign-in timed out. Please try again.",
              ),
            );
          },
          5 * 60 * 1000,
        );
      },
    );

  const tokenResponse =
    await fetch(
      "https://oauth2.googleapis.com/token",
      {
        method: "POST",
        headers: {
          "Content-Type":
            "application/x-www-form-urlencoded",
        },
        body:
          new URLSearchParams({
            client_id:
              oauthConfig.clientId,
            client_secret:
              oauthConfig.clientSecret,
            code:
              authorizationResult.code,
            code_verifier:
              codeVerifier,
            grant_type:
              "authorization_code",
            redirect_uri:
              authorizationResult.redirectUri,
          }),
      },
    );

  const tokenData =
    await tokenResponse.json();

  if (
    !tokenResponse.ok ||
    !tokenData.access_token
  ) {
    throw new Error(
      tokenData.error_description ||
        tokenData.error ||
        "Google token exchange failed.",
    );
  }

  const profileResponse =
    await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      {
        headers: {
          Authorization:
            `Bearer ${tokenData.access_token}`,
        },
      },
    );

  const profile =
    await profileResponse.json();

  if (
    !profileResponse.ok ||
    !profile.email
  ) {
    throw new Error(
      "Connected Google account email could not be verified.",
    );
  }

  const storedToken = {
    access_token:
      tokenData.access_token,
    refresh_token:
      tokenData.refresh_token,
    token_type:
      tokenData.token_type ||
      "Bearer",
    scope:
      tokenData.scope ||
      GOOGLE_SCOPE,
    expiry_date:
      Date.now() +
      Number(
        tokenData.expires_in ||
          3600,
      ) *
        1000,
    email:
      profile.email,
  };

  if (
    !storedToken.refresh_token
  ) {
    throw new Error(
      "Google did not return a refresh token. Revoke previous app access and connect again.",
    );
  }

  writeToken(storedToken);

  writeSettings({
    connectedEmail:
      profile.email,
    driveFolderId: "",
    lastError: "",
  });

  return {
    email: profile.email,
  };
}

async function createAutomaticLocalBackup() {
  const settings = readSettings();
  const destination = path.join(
    automaticBackupFolder(),
    backupFileName(),
  );

  const backup =
    await createDatabaseBackup(destination);

  pruneLocalBackups(
    settings.retentionCount,
  );

  writeSettings({
    lastLocalBackupAt: backup.createdAt,
    lastLocalBackupPath: backup.filePath,
    lastError: "",
  });

  return backup;
}

async function performBackup({
  automaticDate = "",
} = {}) {
  const backup =
    await createAutomaticLocalBackup();

  let drive = null;
  let warning = "";

  if (readToken()) {
    try {
      drive = await uploadBackupToDrive(backup);
    } catch (error) {
      warning =
        `Local backup is safe, but Google Drive upload failed: ${error.message}`;

      writeSettings({
        lastError: warning,
      });
    }
  }

  const updates = {
    lastLocalBackupAt: backup.createdAt,
    lastLocalBackupPath: backup.filePath,
  };

  if (automaticDate) {
    updates.lastAutomaticBackupDate =
      automaticDate;
  }

  writeSettings(updates);

  return {
    ok: true,
    backup,
    drive,
    warning,
    message: drive
      ? "Backup saved locally and uploaded to Google Drive."
      : "Backup saved safely on this computer.",
  };
}

const MAX_BACKUP_TIMER_DELAY_MS =
  2_147_000_000;

const FINAL_BACKUP_ALIGNMENT_MS =
  1_000;

function parseDailyBackupTime(value) {
  const normalized =
    /^([01]\d|2[0-3]):[0-5]\d$/.test(
      String(value || ""),
    )
      ? String(value)
      : "22:00";

  const [hours, minutes] =
    normalized
      .split(":")
      .map((part) => Number(part));

  return {
    hours,
    minutes,
  };
}

function backupTargetForDate(
  dailyTime,
  baseDate = new Date(),
) {
  const {
    hours,
    minutes,
  } = parseDailyBackupTime(
    dailyTime,
  );

  const target =
    new Date(baseDate);

  target.setHours(
    hours,
    minutes,
    0,
    0,
  );

  return target;
}

function clearSchedulerTimer() {
  if (schedulerTimer) {
    clearTimeout(schedulerTimer);
  }

  schedulerTimer = null;
}

function nextExactBackupTarget(
  settings,
  now = new Date(),
) {
  const today =
    dateKey(now);

  const target =
    backupTargetForDate(
      settings.dailyTime,
      now,
    );

  const completedToday =
    Boolean(
      settings.lastAutomaticBackupDate,
    ) &&
    settings.lastAutomaticBackupDate >=
      today;

  if (
    completedToday ||
    target.getTime() <= now.getTime()
  ) {
    target.setDate(
      target.getDate() + 1,
    );
  }

  return target;
}

function armExactBackupTimer(target) {
  clearSchedulerTimer();

  const remaining =
    target.getTime() - Date.now();

  if (remaining <= 0) {
    schedulerTimer =
      setTimeout(
        () => {
          runScheduledAutomaticBackup(
            target,
          ).catch(() => {});
        },
        0,
      );

    return;
  }

  if (
    remaining >
    MAX_BACKUP_TIMER_DELAY_MS
  ) {
    schedulerTimer =
      setTimeout(
        () => {
          armExactBackupTimer(
            target,
          );
        },
        MAX_BACKUP_TIMER_DELAY_MS,
      );

    return;
  }

  if (
    remaining >
    FINAL_BACKUP_ALIGNMENT_MS
  ) {
    schedulerTimer =
      setTimeout(
        () => {
          armExactBackupTimer(
            target,
          );
        },
        Math.max(
          1,
          remaining -
            FINAL_BACKUP_ALIGNMENT_MS,
        ),
      );

    return;
  }

  schedulerTimer =
    setTimeout(
      () => {
        runScheduledAutomaticBackup(
          target,
        ).catch(() => {});
      },
      Math.max(
        0,
        remaining,
      ),
    );
}

function scheduleNextExactBackup() {
  const settings =
    readSettings();

  clearSchedulerTimer();

  if (
    !settings.autoBackupEnabled
  ) {
    return;
  }

  armExactBackupTimer(
    nextExactBackupTarget(
      settings,
      new Date(),
    ),
  );
}

async function runScheduledAutomaticBackup(
  scheduledTarget,
) {
  const settings =
    readSettings();

  if (
    !settings.autoBackupEnabled
  ) {
    scheduleNextExactBackup();
    return;
  }

  const scheduledDate =
    dateKey(scheduledTarget);

  if (
    settings.lastAutomaticBackupDate &&
    settings.lastAutomaticBackupDate >=
      scheduledDate
  ) {
    scheduleNextExactBackup();
    return;
  }

  if (
    automaticBackupRunning
  ) {
    schedulerTimer =
      setTimeout(
        () => {
          runScheduledAutomaticBackup(
            scheduledTarget,
          ).catch(() => {});
        },
        250,
      );

    return;
  }

  automaticBackupRunning = true;

  try {
    await performBackup({
      automaticDate:
        scheduledDate,
    });
  } catch (error) {
    writeSettings({
      lastError:
        error instanceof Error
          ? error.message
          : "Automatic backup failed.",
    });
  } finally {
    automaticBackupRunning = false;
    scheduleNextExactBackup();
  }
}

async function checkAutomaticBackup() {
  if (
    automaticBackupRunning
  ) {
    return;
  }

  const settings =
    readSettings();

  if (
    !settings.autoBackupEnabled
  ) {
    return;
  }

  const now =
    new Date();

  const today =
    dateKey(now);

  const target =
    backupTargetForDate(
      settings.dailyTime,
      now,
    );

  const completedToday =
    Boolean(
      settings.lastAutomaticBackupDate,
    ) &&
    settings.lastAutomaticBackupDate >=
      today;

  if (
    now.getTime() <
      target.getTime() ||
    completedToday
  ) {
    return;
  }

  automaticBackupRunning = true;

  try {
    await performBackup({
      automaticDate:
        today,
    });
  } catch (error) {
    writeSettings({
      lastError:
        error instanceof Error
          ? error.message
          : "Missed automatic backup failed.",
    });
  } finally {
    automaticBackupRunning = false;
    scheduleNextExactBackup();
  }

  startScheduler();
}

function startScheduler() {
  stopScheduler();

  const settings =
    readSettings();

  if (
    !settings.autoBackupEnabled
  ) {
    return;
  }

  scheduleNextExactBackup();

  setTimeout(
    () => {
      checkAutomaticBackup()
        .catch(() => {});
    },
    1_000,
  );
}

function stopScheduler() {
  clearSchedulerTimer();
}

function getStatus() {
  const settings = readSettings();
  const oauthConfig = loadOAuthConfig();
  const token = readToken();
  const databasePath = getDatabasePath();

  let databaseSize = 0;

  try {
    databaseSize = fs.statSync(
      databasePath,
    ).size;
  } catch {
    // Database may not exist yet.
  }

  return {
    ok: true,
    configured:
      oauthConfig.ok,
    configurationMessage:
      oauthConfig.ok
        ? ""
        : oauthConfig.message,
    connected: Boolean(
      token?.refresh_token,
    ),
    connectedEmail:
      settings.connectedEmail || "",
    autoBackupEnabled:
      Boolean(settings.autoBackupEnabled),
    dailyTime:
      settings.dailyTime || "22:00",
    retentionCount:
      Number(settings.retentionCount || 30),
    localBackupFolder:
      automaticBackupFolder(),
    databasePath,
    databaseSize,
    databaseSizeText:
      formatBytes(databaseSize),
    lastLocalBackupAt:
      settings.lastLocalBackupAt || "",
    lastLocalBackupPath:
      settings.lastLocalBackupPath || "",
    lastDriveBackupAt:
      settings.lastDriveBackupAt || "",
    lastDriveBackupName:
      settings.lastDriveBackupName || "",
    lastError:
      settings.lastError || "",
  };
}

function configureAutomaticBackup(payload = {}) {
  requireAdmin(payload);

  const dailyTime = cleanText(
    payload.dailyTime,
  );

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(dailyTime)) {
    throw new Error(
      "Select a valid daily backup time.",
    );
  }

  const settings = writeSettings({
    autoBackupEnabled:
      Boolean(payload.enabled),
    dailyTime,
    retentionCount: 30,
    lastError: "",
  });

  startScheduler();


  return {
    ok: true,
    message: settings.autoBackupEnabled
      ? `Automatic daily backup enabled for ${dailyTime}.`
      : "Automatic daily backup disabled.",
    settings,
  };
}

function saveGoogleConfiguration(payload = {}) {
  requireAdmin(payload);

  const oauthConfig =
    loadOAuthConfig();

  if (!oauthConfig.ok) {
    throw new Error(
      oauthConfig.message,
    );
  }

  return {
    ok: true,
    message:
      "Google Drive is ready.",
  };
}

async function connect(payload = {}) {
  requireAdmin(payload);

  const result =
    await requestGoogleAuthorization();

  return {
    ok: true,
    email: result.email,
    message:
      `Google Drive connected: ${result.email}`,
  };
}

function disconnect(payload = {}) {
  requireAdmin(payload);
  deleteToken();

  writeSettings({
    connectedEmail: "",
    driveFolderId: "",
    lastError: "",
  });

  return {
    ok: true,
    message: "Google Drive disconnected.",
  };
}

async function backupNow(payload = {}) {
  requireAdmin(payload);

  return performBackup({
    automaticDate: dateKey(new Date()),
  });
}

async function manualLocalBackup(payload = {}) {
  requireAdmin(payload);

  const defaultDirectory = path.join(
    app.getPath("documents"),
    "Rana Electronics Backups",
    "Manual",
  );

  fs.mkdirSync(
    defaultDirectory,
    { recursive: true },
  );

  const result = await dialog.showSaveDialog({
    title: "Save Rana Electronics Backup",
    defaultPath: path.join(
      defaultDirectory,
      backupFileName(),
    ),
    filters: [
      {
        name: "Rana Electronics Database Backup",
        extensions: ["db"],
      },
    ],
  });

  if (result.canceled || !result.filePath) {
    return {
      ok: false,
      cancelled: true,
      message: "Backup cancelled.",
    };
  }

  const backup = await createDatabaseBackup(
    result.filePath,
  );

  writeSettings({
    lastLocalBackupAt: backup.createdAt,
    lastLocalBackupPath: backup.filePath,
    lastError: "",
  });

  return {
    ok: true,
    backup,
    message: "Local backup saved successfully.",
  };
}

async function createEmergencyBackup() {
  const destination = path.join(
    emergencyBackupFolder(),
    `Before_Restore_${timestamp()}.db`,
  );

  return createDatabaseBackup(destination);
}

async function replaceDatabaseFromFile(sourcePath) {
  if (!isSqliteFile(sourcePath)) {
    throw new Error(
      "Selected backup is not a valid SQLite database.",
    );
  }

  const emergency =
    await createEmergencyBackup();

  const databasePath = getDatabasePath();

  if (typeof closeDatabase === "function") {
    closeDatabase();
  }

  fs.copyFileSync(
    sourcePath,
    databasePath,
  );

  setTimeout(() => {
    app.relaunch();
    app.exit(0);
  }, 700);

  return emergency;
}

async function restoreLocal(payload = {}) {
  requireAdmin(payload);

  const folder = automaticBackupFolder();

  fs.mkdirSync(
    folder,
    { recursive: true },
  );

  const result = await dialog.showOpenDialog({
    title: "Select Rana Electronics Backup",
    defaultPath: folder,
    properties: ["openFile"],
    filters: [
      {
        name: "Rana Electronics Database Backup",
        extensions: ["db"],
      },
    ],
  });

  if (
    result.canceled ||
    !result.filePaths?.[0]
  ) {
    return {
      ok: false,
      cancelled: true,
      message: "Restore cancelled.",
    };
  }

  const emergency =
    await replaceDatabaseFromFile(
      result.filePaths[0],
    );

  return {
    ok: true,
    emergencyBackupPath:
      emergency.filePath,
    message:
      "Backup restored. The application is restarting.",
  };
}

async function listDriveBackups(payload = {}) {
  requireAdmin(payload);

  const backups =
    await listDriveBackupsInternal();

  return {
    ok: true,
    backups,
  };
}

async function restoreDrive(payload = {}) {
  requireAdmin(payload);

  const fileId = cleanText(payload.fileId);
  const fileName = cleanText(
    payload.fileName,
  ) || "Google_Drive_Backup.db";

  if (!fileId) {
    throw new Error(
      "Select a Google Drive backup first.",
    );
  }

  const buffer = await downloadDriveBackup(fileId);
  const temporaryPath = path.join(
    app.getPath("temp"),
    `rana-drive-restore-${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "-")}`,
  );

  fs.writeFileSync(temporaryPath, buffer);

  try {
    const emergency =
      await replaceDatabaseFromFile(
        temporaryPath,
      );

    return {
      ok: true,
      emergencyBackupPath:
        emergency.filePath,
      message:
        "Google Drive backup restored. The application is restarting.",
    };
  } finally {
    try {
      fs.rmSync(
        temporaryPath,
        { force: true },
      );
    } catch {
      // Temporary cleanup is best effort.
    }
  }
}

async function openLocalBackupFolder() {
  const folder = automaticBackupFolder();
  fs.mkdirSync(folder, { recursive: true });

  const error = await shell.openPath(folder);

  if (error) {
    throw new Error(error);
  }

  return {
    ok: true,
    folder,
  };
}

module.exports = {
  startScheduler,
  stopScheduler,
  getStatus,
  verifyAdminCredentials,
  configureAutomaticBackup,
  saveGoogleConfiguration,
  connect,
  disconnect,
  backupNow,
  manualLocalBackup,
  restoreLocal,
  listDriveBackups,
  restoreDrive,
  openLocalBackupFolder,
  checkAutomaticBackup,
};
