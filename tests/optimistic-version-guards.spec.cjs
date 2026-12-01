const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("all optimistic-version game RPCs reject NULL expected versions", () => {
  const migration = read("supabase/migrations/20261201142000_reject_null_game_versions.sql");
  const functions = [
    "ayfar_game_action",
    "ayfar_game_bank_answer",
    "ayfar_game_bank_next",
    "ayfar_game_bank_start",
    "ayfar_game_bank_timeout",
    "ayfar_game_guess_secret",
    "ayfar_game_set_secret",
    "ayfar_game_stop",
    "ayfar_game_update",
  ];

  for (const name of functions) expect(migration).toContain(`'${name}'`);
  expect(migration).toContain("IS DISTINCT FROM p_expected_version");
  expect(migration).toContain("v_changed <> pg_catalog.cardinality(v_expected)");
});
