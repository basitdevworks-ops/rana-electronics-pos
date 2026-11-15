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

const ACCESS_DURATION_MS =
  15 * 60 * 1000;

let accessGrant = {
  userId: null,
  expiresAt: 0,
};

function cleanText(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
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

function isAccessUnlocked(adminId) {
  return (
    accessGrant.userId === adminId &&
    accessGrant.expiresAt > Date.now()
  );
}

function assertUserManagementUnlocked() {
  const admin = getCurrentAdmin();

  if (!isAccessUnlocked(admin.id)) {
    accessGrant = {
      userId: null,
      expiresAt: 0,
    };

    throw new Error(
      "User Management is locked. Enter the current Admin password again.",
    );
  }

  return admin;
}

function getSetting(database, key) {
  return database.prepare(`
    SELECT setting_value AS value
    FROM app_settings
    WHERE setting_key = ?
    LIMIT 1
  `).get(key)?.value || "";
}

function getAccessStatus() {
  const admin = getCurrentAdmin();

  return {
    unlocked:
      isAccessUnlocked(admin.id),
    expiresAt:
      isAccessUnlocked(admin.id)
        ? new Date(
            accessGrant.expiresAt,
          ).toISOString()
        : null,
    durationMinutes: 15,
  };
}

function unlockUserManagement(payload = {}) {
  const database = initializeDatabase();
  const admin = getCurrentAdmin();

  const adminPassword =
    typeof payload.adminPassword === "string"
      ? payload.adminPassword
      : "";

  if (!adminPassword) {
    throw new Error(
      "Current Admin password is required.",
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
      adminPassword,
      user.passwordHash,
    )
  ) {
    throw new Error(
      "Current Admin password is incorrect.",
    );
  }

  accessGrant = {
    userId: admin.id,
    expiresAt:
      Date.now() +
      ACCESS_DURATION_MS,
  };

  return {
    unlocked: true,
    expiresAt:
      new Date(
        accessGrant.expiresAt,
      ).toISOString(),
    durationMinutes: 15,
    message:
      "User Management unlocked for 15 minutes.",
  };
}

function listUsers() {
  const database = initializeDatabase();
  assertUserManagementUnlocked();

  const users = database.prepare(`
    SELECT
      id,
      full_name AS fullName,
      username,
      role,
      is_active AS isActive,
      last_login_at AS lastLoginAt,
      created_at AS createdAt
    FROM users
    WHERE role IN ('admin', 'cashier')
    ORDER BY
      CASE role
        WHEN 'admin' THEN 1
        ELSE 2
      END,
      id
    LIMIT 2
  `).all();

  return {
    users,
    cashierConfigured:
      getSetting(
        database,
        "cashier_configured",
      ) === "1",
    adminCnicConfigured:
      Boolean(
        getSetting(
          database,
          "admin_cnic_hash",
        ),
      ),
  };
}

function updateAdminProfile(payload = {}) {
  const database = initializeDatabase();
  const admin =
    assertUserManagementUnlocked();

  const fullName =
    cleanText(payload.fullName);

  const username =
    cleanText(payload.username);

  if (!fullName) {
    throw new Error(
      "Admin full name is required.",
    );
  }

  if (
    !/^[a-zA-Z0-9._-]{3,40}$/.test(
      username,
    )
  ) {
    throw new Error(
      "Admin username must be 3â€“40 characters and may use letters, numbers, dot, dash or underscore.",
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
    profile: {
      id: admin.id,
      fullName,
      username,
      role: "admin",
    },
    message:
      "Admin profile updated successfully.",
  };
}

function changeAdminPassword(payload = {}) {
  const database = initializeDatabase();
  const admin =
    assertUserManagementUnlocked();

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
      "New Admin password must contain at least 8 characters.",
    );
  }

  if (newPassword !== confirmPassword) {
    throw new Error(
      "New Admin password and confirmation do not match.",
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

  if (!user) {
    throw new Error(
      "Administrator account was not found.",
    );
  }

  if (
    verifyPassword(
      newPassword,
      user.passwordHash,
    )
  ) {
    throw new Error(
      "New Admin password must be different from the current password.",
    );
  }

  database.prepare(`
    UPDATE users
    SET
      password_hash = ?,
      remember_token_hash = NULL,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND role = 'admin'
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

function saveCashier(payload = {}) {
  const database = initializeDatabase();
  assertUserManagementUnlocked();

  const fullName =
    cleanText(payload.fullName);

  const username =
    cleanText(payload.username);

  const newPassword =
    typeof payload.newPassword === "string"
      ? payload.newPassword
      : "";

  const confirmPassword =
    typeof payload.confirmPassword === "string"
      ? payload.confirmPassword
      : "";

  const isActive =
    payload.isActive === true ||
    payload.isActive === 1;

  if (!fullName) {
    throw new Error(
      "Cashier full name is required.",
    );
  }

  if (
    !/^[a-zA-Z0-9._-]{3,40}$/.test(
      username,
    )
  ) {
    throw new Error(
      "Cashier username must be 3â€“40 characters and may use letters, numbers, dot, dash or underscore.",
    );
  }

  if (
    newPassword &&
    newPassword.length < 8
  ) {
    throw new Error(
      "Cashier password must contain at least 8 characters.",
    );
  }

  if (
    newPassword &&
    newPassword !== confirmPassword
  ) {
    throw new Error(
      "Cashier password and confirmation do not match.",
    );
  }

  const cashier = database.prepare(`
    SELECT id
    FROM users
    WHERE role = 'cashier'
    ORDER BY id
    LIMIT 1
  `).get();

  if (!cashier) {
    throw new Error(
      "Cashier account record is missing.",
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
    cashier.id,
  );

  if (duplicate) {
    throw new Error(
      "This username is already in use.",
    );
  }

  const configured =
    getSetting(
      database,
      "cashier_configured",
    ) === "1";

  if (
    isActive &&
    !configured &&
    !newPassword
  ) {
    throw new Error(
      "Set the initial Cashier password before allowing sign in.",
    );
  }

  const newPasswordHash =
    newPassword
      ? hashPassword(newPassword)
      : null;

  const transaction =
    database.transaction(() => {
      database.prepare(`
        UPDATE users
        SET
          full_name = ?,
          username = ?,
          is_active = ?,
          password_hash =
            COALESCE(?, password_hash),
          remember_token_hash =
            CASE
              WHEN ? IS NULL
              THEN remember_token_hash
              ELSE NULL
            END,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND role = 'cashier'
      `).run(
        fullName,
        username,
        isActive ? 1 : 0,
        newPasswordHash,
        newPasswordHash,
        cashier.id,
      );

      if (newPasswordHash) {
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
            updated_at =
              CURRENT_TIMESTAMP
        `).run();
      }
    });

  transaction();

  return {
    success: true,
    ...listUsers(),
    message:
      newPasswordHash
        ? "Cashier account and password updated successfully."
        : "Cashier account updated. Existing password was kept.",
  };
}

module.exports = {
  getAccessStatus,
  unlockUserManagement,
  listUsers,
  updateAdminProfile,
  changeAdminPassword,
  saveCashier,
};
