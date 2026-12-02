// 팀 공지 이미지 아래의 날씨 띠(js/team-shuffle.js 날씨띠붙이기). 날씨는 가짜 응답으로.
//
// 1) 경기 48시간 안(금 13:00, 일 12:00 경기)에 만들면 그림 아래에 띠가 붙는다 — 그림이
//    띠 높이(34px × 2배 = 68px)만큼 길어진다. 48시간 전(화 13:00)에는 띠도 없고 묻지도 않는다.
// 2) 색을 바꿔도 띠는 그대로 붙어 있다.
// 3) 홈 카드와 같은 값 — 받은 줄을 spirit-weather 에 같은 열쇠로 둔다.
// 4) 신호가 끊기면 띠 없이 그대로 — 오류 없음.
// 5) 띠 글씨 명암비 — 색 여섯 가지 모두 날씨 · 받은 시각(0.75 투명도) 4.5 이상.
import { chromium } from "playwright";
import { URL } from "../lib.mjs";

let ok = true;
const 확인 = (맞음, 말) => { if (!맞음) ok = false; console.log(`${맞음 ? "✅" : "❌"} ${말}`); };
const b = await chromium.launch();
const errs = [];

const 가짜 = (d) => {
  const time = Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, "0")}:00`);
  return { hourly: { time, temperature_2m: time.map((_, h) => (h === 12 ? -3.2 : h === 15 ? -0.6 : -2)), weather_code: time.map((_, h) => (h === 13 ? 73 : 3)) } };
};

async function 만들기(시각, { 끊김 = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Asia/Seoul" });
  await ctx.addInitScript(() => { window.__날씨시험 = true; });
  const 물음 = [];
  await ctx.route("https://api.open-meteo.com/**", (route) => {
    물음.push(1);
    if (끊김) return route.abort();
    const d = new globalThis.URL(route.request().url()).searchParams.get("start_date");
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(가짜(d)) });
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.clock.install({ time: new Date(시각) });
  await p.goto(`${URL}/index.html#/`); await p.waitForTimeout(300);
  await p.evaluate(async () => {
    const { ROSTER } = await import("./js/roster.js");
    const sel = ROSTER.slice(0, 12).map((x) => x.name); const asg = {}; sel.forEach((n, i) => (asg[n] = i % 2));
    localStorage.removeItem("spirit-weather");
    localStorage.setItem("spirit-team-builder-draft", JSON.stringify({ teamCount: 2, gameDate: "2026-12-20", selected: sel, assignments: asg }));
  });
  await p.goto(`${URL}/index.html?r=${Math.random()}#/team-shuffle`); await p.waitForTimeout(600);
  await p.click("#ts-image-btn"); await p.waitForTimeout(1000);
  return { p, ctx, 물음 };
}
const 높이 = (p) => p.evaluate(() => document.querySelector(".ts-image-preview img").naturalHeight);

let 띠없음;
{
  const { p, ctx, 물음 } = await 만들기("2026-12-15T13:00:00+09:00");
  띠없음 = await 높이(p);
  확인(물음.length === 0, `화 13:00(경기 71시간 전) — 날씨를 묻지 않음(물음 ${물음.length}) · 그림 높이 ${띠없음}`);
  await ctx.close();
}
{
  const { p, ctx, 물음 } = await 만들기("2026-12-18T13:00:00+09:00");
  const h = await 높이(p);
  확인(h === 띠없음 + 68, `금 13:00(47시간 전) — 날씨 띠가 붙음(그림 ${띠없음} → ${h}px) · 물음 ${물음.length}`);
  const 둔것 = await p.evaluate(() => JSON.parse(localStorage.getItem("spirit-weather") || "null"));
  확인(둔것?.열쇠 === "2026-12-20 12:00-15:00" && 둔것.줄.글 === "12시 −3°C · 15시 −1°C · 눈",
    `홈 카드와 같은 곳에 받아 둠 — ${둔것?.열쇠} "${둔것?.줄?.글}"`);
  const 색 = await p.locator(".ts-color-chip").nth(2).getAttribute("data-color");
  await p.locator(".ts-color-chip").nth(2).click(); await p.waitForTimeout(400);
  확인((await 높이(p)) === h, `색을 ${색} 로 바꿔도 띠가 그대로(그림 ${await 높이(p)}px)`);
  await ctx.close();
}
{
  const { p, ctx } = await 만들기("2026-12-18T13:00:00+09:00", { 끊김: true });
  const h = await 높이(p);
  확인(h === 띠없음, `신호가 끊기면 띠 없이 그대로(그림 ${h}px)`);
  await ctx.close();
}
{
  const ctx = await b.newContext(); const p = await ctx.newPage();
  await p.goto(`${URL}/index.html#/`); await p.waitForTimeout(300);
  const 줄들 = await p.evaluate(async () => {
    const { 공지색 } = await import("./js/team-shuffle.js");
    const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const L = (c) => { const [r, g, bb] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bb; };
    const cr = (a, c) => { const [x, y] = [L(a), L(c)].sort((m, n) => n - m); return +((x + 0.05) / (y + 0.05)).toFixed(2); };
    return ["maple", "kraft", "ginkgo", "snow", "xmas", "night"].map((k) => {
      const P = 공지색(k), ink = hex(P.ink), paper = hex(P.paper), 흐림 = ink.map((v, i) => v * 0.75 + paper[i] * 0.25);
      return [k, cr(ink, paper), cr(흐림, paper)];
    });
  });
  확인(줄들.every(([, a, c]) => a >= 4.5 && c >= 4.5), `띠 명암비(날씨 · 받은 시각) ${줄들.map(([k, a, c]) => `${k} ${a}·${c}`).join(" / ")}`);
  await ctx.close();
}

확인(errs.length === 0, `자바스크립트 오류 ${errs.length}건${errs.length ? " — " + errs[0] : ""}`);
console.log(ok ? "\n✅ 전부 통과" : "\n❌ 실패");
await b.close(); process.exit(ok ? 0 : 1);
