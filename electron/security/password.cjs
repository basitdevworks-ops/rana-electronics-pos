const crypto = require("node:crypto");

const HASH_LENGTH = 64;

function hashPassword(password) {
  if (typeof password !== "string" || password.length < 8) {
    throw new Error("Password must contain at least 8 characters.");
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto
    .scryptSync(password, salt, HASH_LENGTH)
    .toString("hex");

  return `${salt}:${hash}`;
}

function verifyPassword(password, storedPasswordHash) {
  if (
    typeof password !== "string" ||
    typeof storedPasswordHash !== "string" ||
    !storedPasswordHash.includes(":")
  ) {
    return false;
  }

  const [salt, storedHashHex] = storedPasswordHash.split(":");

  if (!salt || !storedHashHex) {
    return false;
  }

  const storedHash = Buffer.from(storedHashHex, "hex");
  const suppliedHash = crypto.scryptSync(
    password,
    salt,
    storedHash.length,
  );

  return (
    storedHash.length === suppliedHash.length &&
    crypto.timingSafeEqual(storedHash, suppliedHash)
  );
}

module.exports = {
  hashPassword,
  verifyPassword,
};
