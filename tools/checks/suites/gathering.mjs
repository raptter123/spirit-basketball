// 경기가 아닌 모임(2027-01-24 신년회) — 일정 · 달력 · 홈에 어떻게 나오는가.
//
// 1) 일정 화면 1/24: 정기 자체전과 신년회가 따로 두 장. 신년회는 '모임' 뱃지(보라) · 안내 글.
// 2) 달력 1/24 점 두 개, 범례에 '모임'.
// 3) 홈(1/21): 큰 카드는 1/24 자체전, 아래 줄에 "모임 · 2027 신년회".
// 4) 모임이 큰 카드가 되면(그날 자체전을 쉬면) '팀 짜기' · '기록 시작' 단추가 없다.
// 5) '올해 마지막 경기' 셈에 모임은 안 든다 — 마지막 경기 뒤에 모임이 있어도 표시가 남는다.
// 6) 모임 뱃지 글씨 명암비 두 테마 4.5 이상.
import { chromium } from "playwright";
import { URL } from "../lib.mjs";

let ok = true;
const 확인 = (맞음, 말) => { if (!맞음) ok = false; console.log(`${맞음 ? "✅" : "❌"} ${말}`); };
const b = await chromium.launch();
const errs = [];

async function 열기(시각, 길 = "#/", theme = "dark") {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Asia/Seoul" });
  await ctx.addInitScript((t) => localStorage.setItem("spirit-theme", t), theme);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.clock.install({ time: new Date(시각) });
  await p.goto(`${URL}/index.html${길}`); await p.waitForTimeout(500);
  return { p, ctx };
}
const 대비 = () => {
  const rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number);
  const L = (c) => { const [r, g, bb] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bb; };
  const 합성 = (fg, bg, a) => fg.map((v, i) => v * a + bg[i] * (1 - a));
  const 바탕 = (e) => {
    const 겹 = [];
    for (let x = e; x; x = x.parentElement) {
      const c = getComputedStyle(x).backgroundColor, m = c.match(/[\d.]+/g);
      if (/transparent/.test(c) || (m && m.length === 4 && +m[3] === 0)) continue;
      겹.push(m.length === 4 ? [m.slice(0, 3).map(Number), +m[3]] : [m.map(Number), 1]);
      if (m.length !== 4) break;
    }
    return 겹.reverse().reduce((acc, [c, a]) => (acc ? 합성(c, acc, a) : c), null) || [255, 255, 255];
  };
  const e = document.querySelector(".event-card .badge-set");
  const [x, y] = [L(rgb(getComputedStyle(e).color)), L(바탕(e))].sort((m, n) => n - m);
  return +((x + 0.05) / (y + 0.05)).toFixed(2);
};

{
  const { p, ctx } = await 열기("2027-01-21T10:00:00+09:00", "#/schedule");
  // 달력을 1월로 두고 24일을 누른다
  const r = await p.evaluate(() => {
    const 칸 = [...document.querySelectorAll(".calendar-day")].find((c) => c.dataset.date === "2027-01-24");
    return { 점: 칸 ? 칸.querySelectorAll(".event-dot").length : -1, 범례: document.querySelector(".calendar-legend").textContent.replace(/\s+/g, " ").trim() };
  });
  확인(r.점 === 2 && r.범례.includes("모임"), `달력 1/24 점 ${r.점}개 · 범례 "${r.범례}"`);
  await p.click('.calendar-day[data-date="2027-01-24"]'); await p.waitForTimeout(300);
  const 카드 = await p.evaluate(() => [...document.querySelectorAll(".event-card")].filter((c) => c.textContent.includes("2027-01-24") || c.textContent.includes("신년회"))
    .map((c) => ({ 뱃지: c.querySelector(".badge").className.replace("badge ", ""), 글: c.textContent.replace(/\s+/g, " ").trim() })));
  const 신년 = 카드.find((c) => c.글.includes("2027 신년회"));
  확인(!!신년 && 신년.뱃지 === "badge-set" && 신년.글.includes("시간미정 — 장소와 함께 예약 뒤 공지") && 신년.글.includes("기록 · 투표를 바탕으로 시상"),
    `일정 화면 신년회 카드 — 뱃지 ${신년?.뱃지} · "${신년?.글.slice(0, 60)}…"`);
  확인(카드.some((c) => c.글.includes("자체전") && !c.글.includes("신년회")), "같은 날 정기 자체전 카드도 따로 있음");
  await ctx.close();
}
{
  const { p, ctx } = await 열기("2027-01-21T10:00:00+09:00");
  const r = await p.evaluate(() => ({
    큰: document.getElementById("home-next-title").textContent.trim(),
    아래: [...document.querySelectorAll(".home-next-rest-title")].map((x) => x.textContent.trim()),
  }));
  확인(r.큰.startsWith("자체전") && r.큰.includes("1월 24일") && r.아래.includes("모임 · 2027 신년회"),
    `홈(1/21) 큰 카드 "${r.큰}" · 아래 줄 ${r.아래.join(" / ")}`);
  await ctx.close();
}
{
  // 그날 자체전을 쉬면 신년회가 큰 카드 — 경기가 아니라 단추가 없다
  const { p, ctx } = await 열기("2027-01-21T10:00:00+09:00");
  await p.evaluate(async () => {
    (await import("./js/events.js")).SKIP_DAYS.push({ date: "2027-01-24", title: "자체전", reason: "시험" });
    location.hash = "#/schedule";
  });
  await p.waitForTimeout(300);
  await p.evaluate(() => { location.hash = "#/"; }); await p.waitForTimeout(400);
  const r = await p.evaluate(() => ({
    큰: document.getElementById("home-next-title").textContent.trim(),
    단추: document.querySelectorAll(".home-next .home-next-btns a").length,
    표시: document.querySelector(".home-next-mark")?.textContent || "",
  }));
  확인(r.큰.includes("2027 신년회") && r.단추 === 0 && r.표시 === "", `모임이 큰 카드면 "${r.큰}" · 단추 ${r.단추}개 · 해 표시 없음`);
  await ctx.close();
}
{
  // 마지막 경기 뒤에 모임이 있어도 '올해 마지막 경기' 는 그대로
  const { p, ctx } = await 열기("2027-12-23T10:00:00+09:00");
  const r = await p.evaluate(async () => {
    const E = await import("./js/events.js");
    E.EVENTS.push({ date: "2027-12-30", title: "송년회", type: "모임" });
    const 경기 = { date: "2027-12-26", title: "자체전", type: "자체전" };
    return { 경기: E.해끝일정(경기), 모임: E.해끝일정({ date: "2027-12-30", title: "송년회", type: "모임" }) };
  });
  확인(r.경기 === "마지막" && r.모임 === null, `12/26 자체전 뒤 12/30 모임이 있어도 "${r.경기}" · 모임 자체는 ${r.모임}`);
  await ctx.close();
}
for (const theme of ["dark", "light"]) {
  const { p, ctx } = await 열기("2027-01-21T10:00:00+09:00", "#/schedule", theme);
  await p.click('.calendar-day[data-date="2027-01-24"]'); await p.waitForTimeout(300);
  const cr = await p.evaluate(대비);
  확인(cr >= 4.5, `${theme === "dark" ? "어두운" : "밝은"} 테마 '모임' 뱃지 명암비 ${cr}`);
  await ctx.close();
}

확인(errs.length === 0, `자바스크립트 오류 ${errs.length}건${errs.length ? " — " + errs[0] : ""}`);
console.log(ok ? "\n✅ 전부 통과" : "\n❌ 실패");
await b.close(); process.exit(ok ? 0 : 1);
