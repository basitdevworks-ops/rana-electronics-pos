const fs = require("node:fs");
const path = require("node:path");
const { app } = require("electron");

function configureAppIdentity() {
  const userDataPath = path.join(
    app.getPath("appData"),
    "Rana Electronics POS",
  );

  fs.mkdirSync(userDataPath, {
    recursive: true,
  });

  app.setName("Rana Electronics POS");
  app.setPath("userData", userDataPath);
}

module.exports = {
  configureAppIdentity,
};
