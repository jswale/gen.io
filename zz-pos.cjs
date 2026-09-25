const { chromium } = require("@playwright/test");

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({
    viewport: { width: 1280, height: 900 },
  });
  await p.goto("http://localhost:3100/login", { waitUntil: "networkidle" });
  await p.fill('input[type="email"]', "sample@exemple.fr");
  await p.fill('input[type="password"]', "sample-1234");
  await p.click('button[type="submit"]');
  await p.waitForURL(/\/trees/, { timeout: 10000 });
  await p.goto("http://localhost:3100/trees/test", { waitUntil: "load", timeout: 30000 });
  await p.waitForSelector('[data-testid="family-chart"] .card_cont', { timeout: 20000 });
  await p.waitForTimeout(1500);
  const info = await p.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-testid="family-chart"] .card_cont')];
    const el = (c) => c.querySelector(".card");
    const out = cards.map((c) => {
      const r = el(c).getBoundingClientRect();
      const t = el(c).innerText.split("\n")[0] || "";
      return { t, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    });
    out.sort((a, b) => a.y - b.y || a.x - b.x);
    return { viewportW: window.innerWidth, cards: out };
  });
  console.log(JSON.stringify(info, null, 2));
  await b.close();
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });