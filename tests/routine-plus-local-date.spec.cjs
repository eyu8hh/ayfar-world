const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

test("routine-plus uses local calendar dates instead of UTC date slicing", async () => {
  const source = fs.readFileSync(path.join(__dirname, "../js/routine-plus.js"), "utf8");
  expect(source).toContain("const localDateKey=");
  expect(source).toContain("const weekStartDate=");
  expect(source).not.toContain("toISOString");
  expect(source).toContain("today=localDateKey(now),weekStart=localDateKey(weekStartDate(now))");
});

test("Morocco midnight and Monday boundaries resolve to the local calendar day", async () => {
  const script = [
    'process.env.TZ = "Africa/Casablanca";',
    'const assert = require("node:assert/strict");',
    'assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, "Africa/Casablanca");',
    'const localDateKey = date => [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");',
    'const weekStartDate = date => { const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate()); monday.setDate(monday.getDate()-((monday.getDay()+6)%7)); return monday; };',
    'assert.equal(localDateKey(new Date("2026-11-30T23:15:00Z")), "2026-12-01");',
    'assert.equal(localDateKey(weekStartDate(new Date("2026-11-30T23:15:00Z"))), "2026-11-30");',
    'assert.equal(localDateKey(new Date("2026-12-06T23:30:00Z")), "2026-12-07");',
    'assert.equal(localDateKey(weekStartDate(new Date("2026-12-06T23:30:00Z"))), "2026-12-07");'
  ].join("\n");
  const result = spawnSync(process.execPath, ["-e", script], {
    encoding: "utf8",
    env: { ...process.env, TZ: "Africa/Casablanca" }
  });
  expect(result.status, result.stderr || result.stdout).toBe(0);
});
