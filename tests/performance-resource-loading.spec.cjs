const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("initial page defers scripts and does not block on remote font or icon CSS", () => {
  const html = read("index.html");
  const scripts = [...html.matchAll(/<script\\b[^>]*\\bsrc="[^"]+"[^>]*>/g)].map(match => match[0]);
  const sources = scripts.map(tag => tag.match(/\\bsrc="([^"]+)"/)?.[1] || "");

  expect(scripts.length).toBeGreaterThan(20);
  expect(scripts.every(tag => /\\bdefer\\b/.test(tag))).toBe(true);
  expect(sources.indexOf("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2")).toBeLessThan(sources.indexOf("js/supabase-config.js"));
  expect(sources.indexOf("js/supabase-client.js")).toBeLessThan(sources.indexOf("js/app.js?v=54"));
  expect(html).toContain('<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?');
  expect(html).toContain('<link rel="preload" as="style" href="https://cdn.jsdelivr.net/npm/bootstrap-icons');
  expect(html).toContain('<noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?');
  expect(html).toContain('<noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons');
  expect(html).toContain('<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>');
});
