const crypto = require("node:crypto");

const {
  initializeDatabase,
} = require("../database/database.cjs");

const {
  hashPassword,
  verifyPassword,
} = require("../security/password.cjs");

let currentSession = null;

function cleanText(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function normalizeCnic(value) {
  return cleanText(value)
    .replace(/\D/g, "");
}

function createSafeUser(user) {
  return {
    id: user.id,
    fullName: user.full_name,
    username: user.username,
    role: user.role,
  };
}

function login(credentials = {}) {
  const username =
    cleanText(credentials.username);

  const password =
    typeof credentials.password === "string"
      ? credentials.password
      : "";

  if (!username || !password) {
    return {
      success: false,
      message:
        "Username and password are required.",
    };
  }

  const database = initializeDatabase();

  const user = database.prepare(`
    SELECT
      id,
      full_name,
      username,
      password_hash,
      role,
      is_active
    FROM users
    WHERE username = ?
      AND role IN ('admin', 'cashier')
    LIMIT 1
  `).get(username);

  const passwordIsCorrect =
    user &&
    verifyPassword(
      password,
      user.password_hash,
    );

  if (!user || !passwordIsCorrect) {
    return {
      success: false,
      message:
        "Invalid username or password.",
    };
  }

  if (user.is_active !== 1) {
    return {
      success: false,
      message:
        "This user account has been disabled.",
    };
  }

  database.prepare(`
    UPDATE users
    SET
      last_login_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(user.id);

  const safeUser = createSafeUser(user);

  currentSession = {
    sessionId:
      crypto.randomBytes(32).toString("hex"),
    user: safeUser,
  };

  return {
    success: true,
    user: safeUser,
  };
}

function logout() {
  currentSession = null;

  return {
    success: true,
  };
}

function getSession() {
  if (!currentSession) {
    return {
      isAuthenticated: false,
      user: null,
    };
  }

  return {
    isAuthenticated: true,
    user: currentSession.user,
  };
}

function updateCurrentSessionUser(user) {
  if (
    currentSession?.user &&
    user?.id === currentSession.user.id
  ) {
    currentSession.user = {
      ...currentSession.user,
      ...user,
    };
  }
}

function getSetting(database, key) {
  return database.prepare(`
    SELECT setting_value AS value
    FROM app_settings
    WHERE setting_key = ?
    LIMIT 1
  `).get(key)?.value || "";
}

function getRecoveryStatus() {
  const database = initializeDatabase();

  const cashier = database.prepare(`
    SELECT
      username,
      is_active AS isActive
    FROM users
    WHERE role = 'cashier'
    ORDER BY id
    LIMIT 1
  `).get();

  return {
    success: true,
    cnicConfigured:
      Boolean(
        getSetting(
          database,
          "admin_cnic_hash",
        ),
      ),
    cashierConfigured:
      getSetting(
        database,
        "cashier_configured",
      ) === "1",
    cashierActive:
      cashier?.isActive === 1,
  };
}

function getLockRow(database, resetKey) {
  return database.prepare(`
    SELECT
      failed_attempts AS failedAttempts,
      locked_until AS lockedUntil,
      CASE
        WHEN locked_until IS NOT NULL
          AND locked_until > CURRENT_TIMESTAMP
        THEN 1
        ELSE 0
      END AS isLocked
    FROM auth_reset_attempts
    WHERE reset_key = ?
    LIMIT 1
  `).get(resetKey);
}

function assertNotLocked(
  database,
  resetKey,
) {
  const row =
    getLockRow(
      database,
      resetKey,
    );

  if (row?.isLocked === 1) {
    throw new Error(
      `Too many failed attempts. Try again after ${row.lockedUntil}.`,
    );
  }
}

function auditReset(
  database,
  accountType,
  targetUsername,
  result,
) {
  database.prepare(`
    INSERT INTO auth_reset_audit (
      account_type,
      target_username,
      verification_result
    )
    VALUES (?, ?, ?)
  `).run(
    accountType,
    targetUsername || null,
    result,
  );
}

function registerFailedAttempt(
  database,
  resetKey,
  accountType,
  targetUsername,
) {
  const existing =
    getLockRow(
      database,
      resetKey,
    );

  const previousAttempts =
    existing?.isLocked === 1
      ? Number(existing.failedAttempts || 0)
      : Number(existing?.failedAttempts || 0);

  const failedAttempts =
    previousAttempts + 1;

  const shouldLock =
    failedAttempts >= 5;

  const lockedUntil =
    shouldLock
      ? database.prepare(`
          SELECT
            datetime(
              'now',
              '+15 minutes'
            ) AS value
        `).get().value
      : null;

  database.prepare(`
    INSERT INTO auth_reset_attempts (
      reset_key,
      failed_attempts,
      locked_until,
      updated_at
    )
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(reset_key)
    DO UPDATE SET
      failed_attempts =
        excluded.failed_attempts,
      locked_until =
        excluded.locked_until,
      updated_at =
        CURRENT_TIMESTAMP
  `).run(
    resetKey,
    failedAttempts,
    lockedUntil,
  );

  auditReset(
    database,
    accountType,
    targetUsername,
    "failed",
  );

  if (shouldLock) {
    throw new Error(
      "Verification failed five times. Password recovery is locked for 15 minutes.",
    );
  }

  const remaining =
    5 - failedAttempts;

  throw new Error(
    `Verification failed. ${remaining} attempt(s) remaining.`,
  );
}

function clearFailedAttempts(
  database,
  resetKey,
) {
  database.prepare(`
    DELETE FROM auth_reset_attempts
    WHERE reset_key = ?
  `).run(resetKey);
}

function validateNewPassword(payload) {
  const newPassword =
    typeof payload.newPassword === "string"
      ? payload.newPassword
      : "";

  const confirmPassword =
    typeof payload.confirmPassword === "string"
      ? payload.confirmPassword
      : "";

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

  return newPassword;
}

function forgotPassword(payload = {}) {
  const database = initializeDatabase();

  const accountType =
    cleanText(payload.accountType)
      .toLowerCase();

  if (
    ![
      "admin",
      "cashier",
    ].includes(accountType)
  ) {
    throw new Error(
      "Select Admin or Cashier account recovery.",
    );
  }

  const newPassword =
    validateNewPassword(payload);

  const adminCnic =
    normalizeCnic(payload.adminCnic);

  if (adminCnic.length !== 13) {
    throw new Error(
      "Enter the complete 13-digit admin CNIC.",
    );
  }

  const adminCnicHash =
    getSetting(
      database,
      "admin_cnic_hash",
    );

  if (!adminCnicHash) {
    throw new Error(
      "Admin CNIC has not been configured in Settings yet.",
    );
  }

  if (accountType === "admin") {
    const adminUsername =
      cleanText(payload.adminUsername);

    const resetKey =
      `admin:${adminUsername.toLowerCase()}`;

    assertNotLocked(
      database,
      resetKey,
    );

    const admin = database.prepare(`
      SELECT
        id,
        username
      FROM users
      WHERE username = ?
        AND role = 'admin'
        AND is_active = 1
      LIMIT 1
    `).get(adminUsername);

    const verified =
      Boolean(admin) &&
      verifyPassword(
        adminCnic,
        adminCnicHash,
      );

    if (!verified) {
      registerFailedAttempt(
        database,
        resetKey,
        "admin",
        adminUsername,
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

    clearFailedAttempts(
      database,
      resetKey,
    );

    auditReset(
      database,
      "admin",
      admin.username,
      "success",
    );

    currentSession = null;

    return {
      success: true,
      message:
        "Admin password reset successfully. Please sign in with the new password.",
    };
  }

  const cashierUsername =
    cleanText(payload.cashierUsername);

  const adminUsername =
    cleanText(payload.adminUsername);

  const adminPassword =
    typeof payload.adminPassword === "string"
      ? payload.adminPassword
      : "";

  const resetKey =
    `cashier:${cashierUsername.toLowerCase()}`;

  assertNotLocked(
    database,
    resetKey,
  );

  const admin = database.prepare(`
    SELECT
      id,
      username,
      password_hash AS passwordHash
    FROM users
    WHERE username = ?
      AND role = 'admin'
      AND is_active = 1
    LIMIT 1
  `).get(adminUsername);

  const cashier = database.prepare(`
    SELECT
      id,
      username,
      is_active AS isActive
    FROM users
    WHERE username = ?
      AND role = 'cashier'
    LIMIT 1
  `).get(cashierUsername);

  const verified =
    Boolean(admin) &&
    Boolean(cashier) &&
    verifyPassword(
      adminPassword,
      admin.passwordHash,
    ) &&
    verifyPassword(
      adminCnic,
      adminCnicHash,
    );

  if (!verified) {
    registerFailedAttempt(
      database,
      resetKey,
      "cashier",
      cashierUsername,
    );
  }

  database.prepare(`
    UPDATE users
    SET
      password_hash = ?,
      remember_token_hash = NULL,
      is_active = 1,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    hashPassword(newPassword),
    cashier.id,
  );

  database.prepare(`
    INSERT INTO app_settings (
      setting_key,
      setting_value,
      updated_at
    )
    VALUES (
      'cashier_configured',
      '1',
      CURRENT_TIMESTAMP
    )
    ON CONFLICT(setting_key)
    DO UPDATE SET
      setting_value = '1',
      updated_at = CURRENT_TIMESTAMP
  `).run();

  clearFailedAttempts(
    database,
    resetKey,
  );

  auditReset(
    database,
    "cashier",
    cashier.username,
    "success",
  );

  currentSession = null;

  return {
    success: true,
    message:
      "Cashier password reset successfully. Please sign in with the new password.",
  };
}

module.exports = {
  login,
  logout,
  getSession,
  getRecoveryStatus,
  forgotPassword,
  updateCurrentSessionUser,
};
