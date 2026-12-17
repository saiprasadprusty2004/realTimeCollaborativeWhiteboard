const { test } = require("node:test");
const assert = require("node:assert/strict");
const { configurationError, connectionError } = require("../config/db");

test("configuration identifies missing variables and Atlas placeholders", () => {
  const env = { JWT_SECRET: "x".repeat(32), MONGODB_URI: "mongodb+srv://user:p%40ss@cluster.example/sketchroom" };
  assert.equal(configurationError(env), undefined);
  assert.match(configurationError({}), /MONGODB_URI/);
  assert.match(configurationError({ ...env, JWT_SECRET: "short" }), /JWT_SECRET/);
  assert.match(configurationError({ ...env, MONGODB_URI: "mongodb+srv://user:<db_password>@cluster.example/" }), /placeholders/);
});

test("connection diagnostics distinguish failures and never echo driver messages", () => {
  const message = "mongodb://user:private-value@db.example";
  const unreachable = { name: "MongooseServerSelectionError", message };
  const cases = [
    [unreachable, /IP access list/],
    [{ ...unreachable, reason: { servers: new Map([["db", {error: {code:18, message}}]]) } }, /authentication failed/],
    [{ message, code: "ENOTFOUND" }, /DNS/],
    [{ message, name: "MongoParseError" }, /Invalid MONGODB_URI/],
    [{ message }, /connection failed/]
  ];
  for (const [err, pattern] of cases) {
    const diagnostic = connectionError(err);
    assert.match(diagnostic, pattern);
    assert.doesNotMatch(diagnostic, /private-value|db\.example/);
  }
});
