const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("pet care realtime bursts are coalesced and stale user responses are ignored", () => {
  const pets = read("js/pets.js");
  expect(pets).toContain("loadPromise=null,loadQueued=false,refreshTimer=null");
  expect(pets).toContain("function scheduleLoad()");
  expect(pets).toContain("refreshTimer=setTimeout(()=>{refreshTimer=null;load();},120)");
  expect(pets).toContain("if(loadPromise){loadQueued=true;return loadPromise;}");
  expect(pets).toContain("if(user?.id!==activeUserId||document.hidden)return;");
  expect(pets).toContain("if(loadQueued){loadQueued=false;queueMicrotask(");
  expect(pets).toContain('table:"ayfar_pets"},scheduleLoad');
  expect(pets).toContain('table:"ayfar_pet_care_log"},scheduleLoad');
});

test("routine and habit realtime bursts share one bounded refresh and request only visible data fields", () => {
  const routine = read("js/routine-plus.js");
  expect(routine).toContain("function scheduleLoad()");
  expect(routine).toContain("if(loadPromise){loadQueued=true;return loadPromise;}");
  expect(routine).toContain("if(user?.id!==activeUserId||document.hidden)return;");
  expect(routine).toContain('table:"ayfar_routine_schedule"},scheduleLoad');
  expect(routine).toContain('table:"ayfar_habits"},scheduleLoad');
  expect(routine).toContain('table:"ayfar_habit_checkins"},scheduleLoad');
  expect(routine).toContain('.select("id,user_id,title,category,start_time,end_time,days,visibility,created_at")');
  expect(routine).toContain('.select("id,user_id,title,icon,frequency,visibility,created_at")');
  expect(routine).toContain('.select("habit_id,check_date")');
});

test("pet views request only fields rendered by the pet cards and recent-care list", () => {
  const pets = read("js/pets.js");
  expect(pets).toContain('.select("owner_id,pet_name,species,level,xp,hunger,thirst,energy,hygiene,happiness,updated_at")');
  expect(pets).toContain('.select("pet_owner,cared_by,action_key,created_at")');
  expect(pets).not.toContain('from("ayfar_pets").select("*")');
  expect(pets).not.toContain('from("ayfar_pet_care_log").select("*")');
});
