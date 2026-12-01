const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

test("pet care serializes same-avatar actions before cooldown validation", async () => {
  const migrationPath = path.join(
    __dirname,
    "../supabase/migrations/20261201113000_pet_care_concurrency_lock.sql"
  );
  const sql = fs.readFileSync(migrationPath, "utf8");
  const lockAt = sql.indexOf("FOR UPDATE;");
  const cooldownAt = sql.indexOf("care_log.created_at > pg_catalog.clock_timestamp()");
  const updateAt = sql.indexOf("UPDATE public.ayfar_pets AS pet");
  const insertAt = sql.indexOf("INSERT INTO public.ayfar_pet_care_log");

  expect(lockAt).toBeGreaterThan(-1);
  expect(cooldownAt).toBeGreaterThan(lockAt);
  expect(updateAt).toBeGreaterThan(cooldownAt);
  expect(insertAt).toBeGreaterThan(updateAt);
  expect(sql).toContain("SET search_path = ''");
  expect(sql).toContain("auth.uid() IS NULL");
  expect(sql).toContain("FROM PUBLIC, anon");
  expect(sql).toContain("TO authenticated");
});
