const { test, expect } = require("@playwright/test");

test("connection badge reflects verified backend and browser offline states", async ({ page }) => {
  await page.route(url => ["fonts.googleapis.com", "fonts.gstatic.com", "cdn.jsdelivr.net", "unpkg.com"].includes(url.hostname), route => route.abort());
  await page.route("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2", route =>
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: "window.supabase={createClient:()=>({auth:{onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),getSession:async()=>({data:{session:null}})},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null,error:null})})})})})};"
    })
  );
  await page.goto("/");
  await page.evaluate(() => {
    window.ayfarSupabase = {
      auth: { getUser: async () => ({ data: { user: { id: "qa-ayoub" } }, error: null }) },
      from() {
        return { select() { return { eq() { return { maybeSingle: async () => ({ data: { id: "qa-ayoub" }, error: null }) }; } }; } };
      }
    };
    window.AYFAR_ConnectionStatus.init();
  });
  const status = page.locator("#connection-status");
  await expect(status).toHaveAttribute("data-state", "online");
  await expect(status).toHaveText("● متصل");

  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(status).toHaveAttribute("data-state", "offline");
  await expect(status).toHaveText("● دون اتصال");

  await page.evaluate(() => {
    window.ayfarSupabase.from = () => ({ select() { return { eq() { return { maybeSingle: async () => ({ data: null, error: new Error("network unavailable") }) }; } }; } });
    window.dispatchEvent(new Event("online"));
  });
  await expect(status).toHaveAttribute("data-state", "error");
  await expect(status).toHaveText("● تعذر الاتصال");
});
