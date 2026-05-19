import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

test("package test scripts reference real test files", () => {
  const packageJson = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "package.json"), "utf8"),
  ) as {
    scripts?: Record<string, string>;
  };

  const scripts = packageJson.scripts ?? {};
  const filePattern = /tests\/[A-Za-z0-9._-]+\.(?:ts|mts|mjs)/g;

  for (const [name, script] of Object.entries(scripts)) {
    if (!name.startsWith("test")) continue;
    const matches = script.match(filePattern) ?? [];
    for (const match of matches) {
      assert.equal(
        fs.existsSync(path.join(process.cwd(), match)),
        true,
        `script "${name}" references missing test file ${match}`,
      );
    }
  }
});
