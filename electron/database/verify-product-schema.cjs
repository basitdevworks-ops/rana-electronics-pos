const { app } = require("electron");

const {
  configureAppIdentity,
} = require("../config/app-identity.cjs");

const {
  initializeDatabase,
  closeDatabase,
  getDatabasePath,
} = require("./database.cjs");

configureAppIdentity();

app
  .whenReady()
  .then(() => {
    const database = initializeDatabase();

    const tables = database
      .prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name NOT LIKE 'sqlite_%'
        ORDER BY name
      `)
      .all();

    const categoryCount = database
      .prepare(`
        SELECT COUNT(*) AS count
        FROM categories
      `)
      .get();

    console.log("");
    console.log("Database:", getDatabasePath());
    console.log("Tables:");

    for (const table of tables) {
      console.log(`- ${table.name}`);
    }

    console.log("");
    console.log(
      `Default categories: ${categoryCount.count}`,
    );
  })
  .then(() => {
    closeDatabase();
    app.quit();
  })
  .catch((error) => {
    console.error(error);
    closeDatabase();
    app.exit(1);
  });
