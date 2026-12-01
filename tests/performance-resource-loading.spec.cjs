const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("initial page defers scripts and does not block on remote font or icon CSS", () => {
  const html = read("index.html");
  const appCss = read("css/app.css");
  const numericLegibility = read("js/numeric-legibility.js");
  const scripts = [...html.matchAll(/<script[^>]*src="[^"]+"[^>]*>/g)].map(match => match[0]);
  const sources = scripts.map(tag => tag.match(/src="([^"]+)"/)?.[1] || "");

  expect(scripts.length).toBeGreaterThan(20);
  expect(scripts.every(tag => tag.includes("defer"))).toBe(true);
  expect(sources.indexOf("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2")).toBeLessThan(sources.indexOf("js/supabase-config.js"));
  expect(sources.indexOf("js/supabase-client.js")).toBeLessThan(sources.indexOf("js/app.js?v=54"));
  expect(sources).toContain("js/numeric-legibility.js?v=3");
  expect(numericLegibility).toContain("requestIdleCallback");
  expect(numericLegibility).toContain("const pending=new Set()");
  expect(html).toContain("&family=Tajawal:wght@400;500;700;800&display=swap");
  expect(appCss).not.toContain("@import url('https://fonts.googleapis.com");
  expect(html).toContain('<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?');
  expect(html).toContain('<link rel="preload" as="style" href="https://cdn.jsdelivr.net/npm/bootstrap-icons');
  expect(html).toContain('<noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?');
  expect(html).toContain('<noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons');
  expect(html).toContain('<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>');
});
