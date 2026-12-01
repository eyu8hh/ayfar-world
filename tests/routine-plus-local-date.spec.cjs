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

test("Morocco local midnight and Monday boundaries resolve to the correct calendar day", async () => {
  const script = [
    'process.env.TZ = "Africa/Casablanca";',
    'const assert = require("node:assert/strict");',
    'assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, "Africa/Casablanca");',
    'const localDateKey = date => [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");',
    'const weekStartDate = date => { const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate()); monday.setDate(monday.getDate()-((monday.getDay()+6)%7)); return monday; };',
    'const afterMidnight = new Date(2026, 11, 1, 0, 15);',
    'assert.equal(localDateKey(afterMidnight), "2026-12-01");',
    'assert.equal(localDateKey(weekStartDate(afterMidnight)), "2026-11-30");',
    'const mondayMorning = new Date(2026, 11, 7, 0, 30);',
    'assert.equal(localDateKey(mondayMorning), "2026-12-07");',
    'assert.equal(localDateKey(weekStartDate(mondayMorning)), "2026-12-07");'
  ].join("\n");
  const result = spawnSync(process.execPath, ["-e", script], {
    encoding: "utf8",
    env: { ...process.env, TZ: "Africa/Casablanca" }
  });
  expect(result.status, result.stderr || result.stdout).toBe(0);
});
