const { app } = require("electron");
const {
  initializeDatabase,
  closeDatabase,
  getDatabasePath,
} = require("./database/database.cjs");
const {
  hashPassword,
} = require("./security/password.cjs");

async function seedAdministrator() {
  const username =
    process.env.RANA_ADMIN_USERNAME?.trim();

  const password =
    process.env.RANA_ADMIN_PASSWORD;

  if (!username || !password) {
    throw new Error(
      "Administrator username or password was not provided.",
    );
  }

  if (password.length < 8) {
    throw new Error(
      "Administrator password must contain at least 8 characters.",
    );
  }

  const database = initializeDatabase();
  const passwordHash = hashPassword(password);

  const existingUser = database
    .prepare(`
      SELECT id
      FROM users
      WHERE username = ?
    `)
    .get(username);

  if (existingUser) {
    database
      .prepare(`
        UPDATE users
        SET
          full_name = ?,
          password_hash = ?,
          role = 'admin',
          is_active = 1,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .run(
        "Administrator",
        passwordHash,
        existingUser.id,
      );

    console.log(
      "Administrator account updated successfully.",
    );
  } else {
    database
      .prepare(`
        INSERT INTO users (
          full_name,
          username,
          password_hash,
          role,
          is_active
        )
        VALUES (?, ?, ?, 'admin', 1)
      `)
      .run(
        "Administrator",
        username,
        passwordHash,
      );

    console.log(
      "Administrator account created successfully.",
    );
  }

  console.log(`Database created at: ${getDatabasePath()}`);
}

app
  .whenReady()
  .then(seedAdministrator)
  .then(() => {
    closeDatabase();
    app.quit();
  })
  .catch((error) => {
    console.error(error.message);
    closeDatabase();
    app.exit(1);
  });
