const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("design v168 layer is last, precached, and dead assets are gone", () => {
  const html = read("index.html"), worker = read("service-worker.js");
  expect(html.indexOf("css/ayfar-design-v168.css?v=168"))
    .toBeGreaterThan(html.indexOf("css/ayfar-excellence-v167.css?v=167"));
  expect(worker).toContain("ayfar-world-shell-v168");
  expect(worker).toContain("./css/ayfar-design-v168.css?v=168");
  expect(worker).toContain("./css/ayfar-excellence-v167.css?v=167");
  expect(worker).not.toContain(".sql");
  expect(fs.existsSync(path.join(process.cwd(), "css/3d-interface.css"))).toBe(false);
  expect(fs.existsSync(path.join(process.cwd(), "js/category-navigation.js"))).toBe(false);
});

async function showHome(page, dark) {
  await page.goto("/");
  await page.evaluate(isDark => {
    document.querySelector("#login")?.classList.add("hidden");
    document.querySelector("#home")?.classList.remove("hidden");
    document.body.classList.toggle("ayoub-theme", isDark);
  }, dark);
}

function luminance(rgb) {
  const [r, g, b] = rgb.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number)
    .map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(fg, bg) {
  const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

for (const dark of [false, true]) {
  test(`hero, continue card and countdown are readable (${dark ? "ayoub" : "farahati"} theme)`, async ({ page }) => {
    await showHome(page, dark);
    const colors = await page.evaluate(() => {
      const pick = sel => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { color: cs.color, background: cs.backgroundColor, fontSize: parseFloat(cs.fontSize) };
      };
      return {
        heroTitle: pick("#home-overview>.hero h2"),
        hero: pick("#home-overview>.hero"),
        continueTitle: pick("#home-overview .continue-card h3"),
        continueCard: pick("#home-overview .continue-card"),
        sync: pick("#home-top .sync"),
        nav: pick(".home-section-nav button span"),
        points: [...document.querySelectorAll("#home-our-world .stats article")].map(el => {
          const r = el.getBoundingClientRect();
          return { x: Math.round(r.x), width: Math.round(r.width) };
        }),
        pointNumbers: [...document.querySelectorAll("#home-our-world .stats article>strong")]
          .map(el => getComputedStyle(el).color),
      };
    });
    expect(colors.heroTitle).not.toBeNull();
    // Gradient backgrounds report transparent; the layer sets explicit
    // foregrounds, so assert they are not white-on-light / dark-on-dark by
    // checking the foreground luminance against the theme expectation.
    if (dark) expect(luminance(colors.heroTitle.color)).toBeGreaterThan(0.6);
    else expect(luminance(colors.heroTitle.color)).toBeLessThan(0.2);
    expect(luminance(colors.continueTitle.color)).toBeGreaterThan(0.6);
    expect(colors.sync.fontSize).toBeGreaterThanOrEqual(13);
    expect(colors.nav.fontSize).toBeGreaterThanOrEqual(13);
    // Points: three distinct columns, three distinct number colors.
    expect(new Set(colors.points.map(p => p.x)).size).toBe(3);
    expect(new Set(colors.pointNumbers).size).toBe(3);
    expect(ratio(colors.pointNumbers[1], dark ? "rgb(38,26,34)" : "rgb(255,253,249)")).toBeGreaterThan(3);
  });
}

test("desktop games use a multi-column grid", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await showHome(page, false);
  const columns = await page.evaluate(() =>
    getComputedStyle(document.querySelector("#home-games .games")).gridTemplateColumns.split(" ").length);
  expect(columns).toBeGreaterThanOrEqual(3);
});
