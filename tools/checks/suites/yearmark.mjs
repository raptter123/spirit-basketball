// 홈 '다음 일정' 카드의 "올해 마지막 경기" · "새해 첫 경기" 한 줄(js/events.js 해끝일정).
//
// 1) 12/24 에 열면 다음 일정 12/27(일)이 그해 마지막 — "🎉 올해 마지막 경기".
// 2) 12/17 에 열면 12/20 — 뒤에 12/27 이 있으니 표시 없음.
// 3) 쉬는 날에 12/27 을 넣으면 12/20 이 마지막이 된다.
// 4) 1/1 에 열면 1/3(일) — "🎍 새해 첫 경기". 1/4 에 열면 1/10 — 표시 없음.
// 5) 12/12 대회처럼 중간 일정은 표시 없음.
// 6) 두 테마 모두 글씨 명암비 4.5 이상.
import { chromium } from "playwright";
import { URL } from "../lib.mjs";

let ok = true;
const 확인 = (맞음, 말) => { if (!맞음) ok = false; console.log(`${맞음 ? "✅" : "❌"} ${말}`); };
const b = await chromium.launch();
const errs = [];

async function 열기(시각, theme = "dark") {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Asia/Seoul" });
  await ctx.addInitScript((t) => localStorage.setItem("spirit-theme", t), theme);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.clock.install({ time: new Date(시각) });
  await p.goto(`${URL}/index.html#/`); await p.waitForTimeout(500);
  return { p, ctx };
}
const 카드 = (p) => p.evaluate(() => ({
  제목: document.getElementById("home-next-title")?.textContent.trim(),
  표시: document.querySelector(".home-next-mark")?.textContent.trim() || "",
}));

for (const [시각, 날, 기대] of [
  ["2026-12-24T10:00:00+09:00", "12월 27일", "🎉 올해 마지막 경기"],
  ["2026-12-17T10:00:00+09:00", "12월 20일", ""],
  ["2027-01-01T10:00:00+09:00", "1월 3일", "🎍 새해 첫 경기"],
  ["2027-01-04T10:00:00+09:00", "1월 10일", ""],
  ["2026-12-10T10:00:00+09:00", "12월 12일", ""],
]) {
  const { p, ctx } = await 열기(시각);
  const c = await 카드(p);
  확인(c.제목.includes(날) && c.표시 === 기대, `${시각.slice(0, 10)} 에 열면 ${c.제목} — ${c.표시 || "표시 없음"}`);
  await ctx.close();
}

{
  // 쉬는 날에 12/27 을 넣으면 12/20 이 그해 마지막
  const { p, ctx } = await 열기("2026-12-17T10:00:00+09:00");
  await p.evaluate(async () => {
    (await import("./js/events.js")).SKIP_DAYS.push({ date: "2026-12-27", title: "자체전", reason: "연말" });
    location.hash = "#/schedule";
  });
  await p.waitForTimeout(300);
  await p.evaluate(() => { location.hash = "#/"; }); await p.waitForTimeout(400);
  const c = await 카드(p);
  확인(c.제목.includes("12월 20일") && c.표시 === "🎉 올해 마지막 경기", `12/27 을 쉬면 12/20 이 마지막 — ${c.표시 || "표시 없음"}`);
  await ctx.close();
}

for (const theme of ["dark", "light"]) {
  const { p, ctx } = await 열기("2026-12-24T10:00:00+09:00", theme);
  const cr = await p.evaluate(() => {
    const rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number);
    const L = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const 바탕 = (e) => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; if (!/rgba\(.*, 0\)|transparent/.test(c)) return rgb(c); } return [255, 255, 255]; };
    const el = document.querySelector(".home-next-mark");
    const [x, y] = [L(rgb(getComputedStyle(el).color)), L(바탕(el))].sort((m, n) => n - m);
    return +((x + 0.05) / (y + 0.05)).toFixed(2);
  });
  확인(cr >= 4.5, `${theme === "dark" ? "어두운" : "밝은"} 테마 명암비 ${cr}`);
  await ctx.close();
}

확인(errs.length === 0, `자바스크립트 오류 ${errs.length}건${errs.length ? " — " + errs[0] : ""}`);
console.log(ok ? "\n✅ 전부 통과" : "\n❌ 실패");
await b.close(); process.exit(ok ? 0 : 1);
