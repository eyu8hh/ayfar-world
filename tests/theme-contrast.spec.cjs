const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("contrast repair is loaded after every previous visual layer and precached", () => {
 const html=read("index.html"),worker=read("service-worker.js"),css=read("css/contrast-repair.css");
 expect(html).toContain('css/contrast-repair.css?v=2');
 expect(worker).toContain("ayfar-world-shell-v164");
 expect(worker).toContain("./css/contrast-repair.css?v=2");
 expect(html.indexOf("css/contrast-repair.css?v=2")).toBeGreaterThan(html.indexOf("css/ayfar-design-refresh.css?v=2"));
 expect(css).toContain("body.ayoub-theme #home-overview .home-anniversary");
 expect(css).toContain("body.ayoub-theme #home-games .games>button");
 expect(css).toContain("body.ayoub-theme #pagebody>.panel");
 expect(css).toContain("body.ayoub-theme :is(#login,#home,#pagebody)");
});

test("light and dark account themes give form fields readable text, placeholders and caret", () => {
 const css=read("css/contrast-repair.css");
 expect(css).toContain("body:not(.ayoub-theme)");
 expect(css).toContain("var(--ayfar-field-text)!important");
 expect(css).toContain("color:#edf1f6!important");
 expect(css).toContain("color:#a9b5c5!important");
 expect(css).toContain("-webkit-text-fill-color");
});

test("icons on dashboard cards use explicit theme-aware foreground colors", () => {
 const css=read("css/contrast-repair.css");
 for(const selector of [".metric-icon",".feature-icon",".home-tile-icon",".plan-icon",".more-page-icon",".anniversary-mark"]) expect(css).toContain(selector);
 expect(css).toContain("stroke:currentColor");
 expect(css).toContain("color:#f0d59e!important");
});
