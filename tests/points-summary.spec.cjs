const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("dashboard totals come from completed server-saved matches, not local zero defaults", () => {
 const games=read("js/games.js"),storage=read("js/storage.js"),app=read("js/app.js");
 expect(storage).toContain('points:{ayoub:0,farahati:0,shared:0}');
 expect(games).toContain('client().rpc("ayfar_games_for_current_user",{p_statuses:["finished"],p_limit:50})');
 expect(games).toContain('state.phase!=="finished"');
 expect(games).toContain('state.endedEarly===true');
 expect(games).toContain('totals.ayoub+=Number.isFinite(a)&&a>0?a:0');
 expect(games).toContain('totals.farahati+=Number.isFinite(f)&&f>0?f:0');
 expect(games).toContain('totals.shared');
 expect(games).toContain('nodes.shared.textContent=format(totals.ayoub+totals.farahati)');
 expect(games).toContain('loadPointTotals();');
 expect(app).toContain('window.AYFAR_Games?.loadOpenGames?.()');
});

test("completed match history requests finished rows", () => {
 const games=read("js/games.js");
 expect(games).toContain('p_statuses:["finished"],p_limit:40');
 expect(games).toContain('x.state?.phase==="finished"&&!x.state?.endedEarly');
});

test("point totals use readable tabular sizing and dark dynamic game panels are not white", () => {
 const css=read("css/contrast-repair.css");
 expect(css).toContain('#home-our-world .stats article>strong');
 expect(css).toContain('font-variant-numeric:tabular-nums');
 expect(css).toContain('font-size:clamp(1.35rem,5vw,1.85rem)');
 for(const selector of [".question-card",".score-strip",".game-scoreboard",".final-result-scores article",".final-highlight",".daily-rating-result"]) expect(css).toContain(selector);
});
