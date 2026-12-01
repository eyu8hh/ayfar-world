const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("network polling pauses in hidden tabs and refreshes when visible", () => {
  const games = read("js/games.js");
  const pets = read("js/pets.js");
  const routine = read("js/routine-plus.js");
  const notifications = read("js/notifications.js");

  expect(games).toContain('document.addEventListener("visibilitychange"');
  expect(games).toContain("if(document.hidden)return;");
  expect(games).toContain("if(document.hidden||!room||room.id!==roomId)return;");
  expect(games).toContain("if(!uid||document.hidden)return;");
  expect(games).toContain('client().rpc("ayfar_game_get",{p_game_id:roomId})');

  expect(pets).toContain("function startPoll(){if(!poll&&!document.hidden&&db&&user)");
  expect(pets).toContain("if(!db||!user||document.hidden)return;");
  expect(pets).toContain('document.addEventListener("visibilitychange"');

  expect(routine).toContain("function startPoll(){if(!poll&&!document.hidden&&db&&user)poll=setInterval(load,25000);");
  expect(routine).toContain("if(!db||!user||document.hidden)return;");
  expect(routine).toContain('document.addEventListener("visibilitychange"');

  expect(notifications).toContain("function stopNotificationPoll()");
  expect(notifications).toContain("function startNotificationPoll()");
  expect(notifications).toContain("if(user&&!window.__ayfarNotificationPoll&&!document.hidden)");
  expect(notifications).toContain("window.__ayfarNotificationVisibilityBound=true");
});
