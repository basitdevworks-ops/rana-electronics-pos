const {
  initializeDatabase,
} = require("../database/database.cjs");

const {
  hashPassword,
  verifyPassword,
} = require("../security/password.cjs");

const {
  getSession,
  updateCurrentSessionUser,
} = require("./auth-service.cjs");

function cleanText(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function normalizeCnic(value) {
  return cleanText(value)
    .replace(/\D/g, "");
}

function getCurrentAdmin() {
  const session = getSession();

  if (
    !session?.isAuthenticated ||
    session?.user?.role !== "admin"
  ) {
    throw new Error(
      "Administrator access is required.",
    );
  }

  return session.user;
}

function getProfile() {
  const database = initializeDatabase();
  const admin = getCurrentAdmin();

  const profile = database.prepare(`
    SELECT
      id,
      full_name AS fullName,
      username,
      role,
      is_active AS isActive,
      last_login_at AS lastLoginAt,
      created_at AS createdAt
    FROM users
    WHERE id = ?
      AND role = 'admin'
    LIMIT 1
  `).get(admin.id);

  if (
    !profile ||
    profile.isActive !== 1
  ) {
    throw new Error(
      "Current administrator account is unavailable.",
    );
  }

  return {
    profile,
  };
}

function updateProfile(payload = {}) {
  const database = initializeDatabase();
  const admin = getCurrentAdmin();

  const fullName =
    cleanText(payload.fullName);

  const username =
    cleanText(payload.username);

  if (!fullName) {
    throw new Error(
      "Full name is required.",
    );
  }

  if (!username) {
    throw new Error(
      "Username is required.",
    );
  }

  if (
    !/^[a-zA-Z0-9._-]{3,40}$/.test(
      username,
    )
  ) {
    throw new Error(
      "Username must be 3â€“40 characters and may use letters, numbers, dot, dash or underscore.",
    );
  }

  const duplicate = database.prepare(`
    SELECT id
    FROM users
    WHERE username = ?
      AND id <> ?
    LIMIT 1
  `).get(
    username,
    admin.id,
  );

  if (duplicate) {
    throw new Error(
      "This username is already in use.",
    );
  }

  database.prepare(`
    UPDATE users
    SET
      full_name = ?,
      username = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND role = 'admin'
  `).run(
    fullName,
    username,
    admin.id,
  );

  updateCurrentSessionUser({
    id: admin.id,
    fullName,
    username,
    role: "admin",
  });

  return {
    success: true,
    profile: getProfile().profile,
    message:
      "Admin account profile updated successfully.",
  };
}

function changePassword(payload = {}) {
  const database = initializeDatabase();
  const admin = getCurrentAdmin();

  const currentPassword =
    typeof payload.currentPassword === "string"
      ? payload.currentPassword
      : "";

  const newPassword =
    typeof payload.newPassword === "string"
      ? payload.newPassword
      : "";

  const confirmPassword =
    typeof payload.confirmPassword === "string"
      ? payload.confirmPassword
      : "";

  if (!currentPassword) {
    throw new Error(
      "Current password is required.",
    );
  }

  if (newPassword.length < 8) {
    throw new Error(
      "New password must contain at least 8 characters.",
    );
  }

  if (newPassword !== confirmPassword) {
    throw new Error(
      "New password and confirmation do not match.",
    );
  }

  if (currentPassword === newPassword) {
    throw new Error(
      "New password must be different from the current password.",
    );
  }

  const user = database.prepare(`
    SELECT
      password_hash AS passwordHash
    FROM users
    WHERE id = ?
      AND role = 'admin'
      AND is_active = 1
    LIMIT 1
  `).get(admin.id);

  if (
    !user ||
    !verifyPassword(
      currentPassword,
      user.passwordHash,
    )
  ) {
    throw new Error(
      "Current password is incorrect.",
    );
  }

  database.prepare(`
    UPDATE users
    SET
      password_hash = ?,
      remember_token_hash = NULL,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    hashPassword(newPassword),
    admin.id,
  );

  return {
    success: true,
    message:
      "Admin password changed successfully.",
  };
}

function getRecoveryStatus() {
  const database = initializeDatabase();
  getCurrentAdmin();

  const settings = Object.fromEntries(
    database.prepare(`
      SELECT
        setting_key AS key,
        setting_value AS value
      FROM app_settings
      WHERE setting_key IN (
        'admin_cnic_hash',
        'admin_cnic_first4',
        'admin_cnic_last4'
      )
    `).all().map((row) => [
      row.key,
      row.value || "",
    ]),
  );

  return {
    configured:
      Boolean(
        settings.admin_cnic_hash,
      ),
    first4:
      settings.admin_cnic_first4 || "",
    last4:
      settings.admin_cnic_last4 || "",
  };
}

function setAdminCnic(payload = {}) {
  const database = initializeDatabase();
  const admin = getCurrentAdmin();

  const currentPassword =
    typeof payload.currentPassword === "string"
      ? payload.currentPassword
      : "";

  const cnic =
    normalizeCnic(payload.cnic);

  const confirmCnic =
    normalizeCnic(
      payload.confirmCnic,
    );

  if (!currentPassword) {
    throw new Error(
      "Current admin password is required.",
    );
  }

  if (cnic.length !== 13) {
    throw new Error(
      "Admin CNIC must contain exactly 13 digits.",
    );
  }

  if (cnic !== confirmCnic) {
    throw new Error(
      "Admin CNIC and confirmation do not match.",
    );
  }

  const user = database.prepare(`
    SELECT
      password_hash AS passwordHash
    FROM users
    WHERE id = ?
      AND role = 'admin'
      AND is_active = 1
    LIMIT 1
  `).get(admin.id);

  if (
    !user ||
    !verifyPassword(
      currentPassword,
      user.passwordHash,
    )
  ) {
    throw new Error(
      "Current admin password is incorrect.",
    );
  }

  const upsert = database.prepare(`
    INSERT INTO app_settings (
      setting_key,
      setting_value,
      updated_at
    )
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(setting_key)
    DO UPDATE SET
      setting_value =
        excluded.setting_value,
      updated_at =
        CURRENT_TIMESTAMP
  `);

  const transaction =
    database.transaction(() => {
      upsert.run(
        "admin_cnic_hash",
        hashPassword(cnic),
      );

      upsert.run(
        "admin_cnic_first4",
        cnic.slice(0, 4),
      );

      upsert.run(
        "admin_cnic_last4",
        cnic.slice(-4),
      );
    });

  transaction();

  return {
    success: true,
    configured: true,
    first4: cnic.slice(0, 4),
    last4: cnic.slice(-4),
    message:
      "Admin recovery CNIC saved securely.",
  };
}

module.exports = {
  getProfile,
  updateProfile,
  changePassword,
  getRecoveryStatus,
  setAdminCnic,
};
