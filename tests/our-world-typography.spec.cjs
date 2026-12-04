const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("Our World typography is loaded last and included in the v164 PWA shell", () => {
  const html = read("index.html");
  const worker = read("service-worker.js");
  const css = read("css/our-world-type-scale-v164.css");
  expect(html).toContain('css/our-world-type-scale-v164.css?v=164');
  expect(worker).toContain("ayfar-world-shell-v164");
  expect(worker).toContain("./css/our-world-type-scale-v164.css?v=164");
  expect(html.indexOf("our-world-type-scale-v164.css?v=164")).toBeGreaterThan(
    html.indexOf("typography-surface-audit-v163.css?v=163")
  );
  for (const selector of [
    "#home-our-world>.heading h3",
    "#home-our-world .stats article>small",
    "#home-our-world .stats article>strong",
    "#home-our-world .feature>b",
    "#home-our-world .feature>em",
    '.home-section-nav [data-home-target="home-our-world"]'
  ]) expect(css).toContain(selector);
});

test("Our World Arabic labels, headings and feature copy keep readable sizes on narrow phones", async ({ page }) => {
  await page.route(/^https:\/\//, route => route.abort());
  for (const width of [390, 360, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.locator("#login").evaluate(el => el.classList.add("hidden"));
    await page.locator("#home").evaluate(el => el.classList.remove("hidden"));
    const metrics = await page.evaluate(() => {
      const size = selector => parseFloat(getComputedStyle(document.querySelector(selector)).fontSize);
      const section = document.querySelector("#home-our-world");
      const stat = section.querySelector(".stats article");
      const number = section.querySelector(".stats article>strong");
      const label = section.querySelector(".stats article>small");
      return {
        heading: size("#home-our-world>.heading h3"),
        nav: size('.home-section-nav [data-home-target="home-our-world"] span'),
        label: parseFloat(getComputedStyle(label).fontSize),
        number: parseFloat(getComputedStyle(number).fontSize),
        featureTitle: size("#home-our-world .feature>b"),
        featureCaption: size("#home-our-world .feature>em"),
        viewport: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        statWidth: stat.clientWidth,
        numberWidth: number.scrollWidth,
        numberClientWidth: number.clientWidth
      };
    });
    expect(metrics.heading, `heading at ${width}px`).toBeGreaterThanOrEqual(21);
    expect(metrics.nav, `nav at ${width}px`).toBeGreaterThanOrEqual(13);
    expect(metrics.label, `stat label at ${width}px`).toBeGreaterThanOrEqual(12);
    expect(metrics.number, `stat number at ${width}px`).toBeGreaterThanOrEqual(21);
    expect(metrics.featureTitle, `feature title at ${width}px`).toBeGreaterThanOrEqual(16);
    expect(metrics.featureCaption, `feature caption at ${width}px`).toBeGreaterThanOrEqual(12);
    expect(metrics.documentWidth, `document overflow at ${width}px`).toBeLessThanOrEqual(width);
    expect(metrics.numberWidth, `number content width at ${width}px`).toBeLessThanOrEqual(metrics.numberClientWidth);
  }
});
