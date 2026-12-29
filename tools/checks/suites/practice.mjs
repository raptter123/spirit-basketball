// 기록 탭 1분 연습 — 가짜 경기로 할 일을 하나씩 시킨다(js/record.js, 12/29 C1).
//
// 1) 시작 화면에 '1분 연습' 이 있고, 팀 편성에서 넘어온 '이 팀으로 시작' 은 첫 화면에 그대로.
// 2) 연습을 켜면 할 일 띠 "연습 1/8" · 결과 보기 / 기록 버리기 줄은 없음.
// 3) 시킨 것과 다른 걸 적으면 "다른 게 적혔어" → 되돌리기로 지우면 사라지고 단계는 그대로.
// 4) 여덟 단계(2점 성공 · 어시 · 3점 실패 · 수비 리바 · 스틸 · 되돌리기 · 교체 · 쿼터)를
//    시킨 대로 누르면 하나씩 넘어가고 "연습 끝".
// 5) 연습하는 동안 진짜 기록(세션 · 보관함)은 한 글자도 안 바뀜. 끝내면 시작 화면.
// 6) 연습 중에도 기록 화면이 한 화면(390×844)에 들어감 · 띠 글씨 명암비 · 단추 44px.
import { chromium } from "playwright";
import { URL } from "../lib.mjs";

let ok = true;
const 확인 = (맞음, 말) => { if (!맞음) ok = false; console.log(`${맞음 ? "✅" : "❌"} ${말}`); };
const b = await chromium.launch();
const errs = [];

// 보관함에 지난 경기 하나를 넣어 둔다 — 연습이 여기를 건드리는지 보려고.
const 지난경기 = JSON.stringify([{ date: "2026-12-20", quarters: 4, q: 4, startedAt: 1766200000000,
  teams: [{ name: "화이트", players: [{ name: "가" }], onCourt: ["가"] }, { name: "퍼플", players: [{ name: "나" }], onCourt: ["나"] }],
  events: [{ t: 1, q: 1, type: "shot", team: 0, player: "가", x: 250, y: 400, pts: 2, made: true }] }]);

async function 열기(theme = "dark") {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${URL}/index.html#/`); await p.waitForTimeout(300);
  await p.evaluate(async ([theme, 지난]) => {
    localStorage.setItem("spirit-theme", theme);
    localStorage.removeItem("spirit-record-session");
    localStorage.setItem("spirit-record-games", 지난);
    const { ROSTER } = await import("./js/roster.js");
    const sel = ROSTER.slice(0, 10).map((x) => x.name);
    const asg = {}; sel.forEach((n, i) => (asg[n] = i % 2));
    localStorage.setItem("spirit-team-builder-draft", JSON.stringify({ teamCount: 2, gameDate: "2026-10-18", selected: sel, assignments: asg }));
  }, [theme, 지난경기]);
  await p.goto(`${URL}/index.html?s=${Math.random()}#/record`); await p.waitForTimeout(600);
  return { p, ctx };
}
const 쉬기 = (p) => p.waitForTimeout(150);
const 눌러 = async (p, sel) => { await p.click(sel); await 쉬기(p); };
// 코트 비율 자리 — 0.5, 0.85 는 골밑(2점), 0.02, 0.95 는 왼쪽 코너 밖(3점).
const 코트 = async (p, fx, fy) => {
  const r = await p.evaluate(([fx, fy]) => { const b = document.getElementById("rec-court-svg").getBoundingClientRect(); return [b.left + b.width * fx, b.top + b.height * fy]; }, [fx, fy]);
  await p.mouse.click(...r); await 쉬기(p);
};
const 칩 = (이름) => `.rec-pchip[data-player="${이름}"]`;
const 띠 = (p) => p.evaluate(() => {
  const el = document.querySelector(".rec-practice");
  return el ? {
    단계: el.querySelector(".rec-pr-step").textContent.trim(),
    말: el.querySelector(".rec-pr-say")?.textContent.trim() ?? "",
    틀림: !!el.querySelector(".rec-pr-oops"),
    아래끝: Math.round(document.querySelector(".rec-log").getBoundingClientRect().bottom),
    단추: document.getElementById("rec-pr-stop")?.textContent.trim(),
  } : null;
});
const 저장 = (p) => p.evaluate(() => [localStorage.getItem("spirit-record-session"), localStorage.getItem("spirit-record-games")]);
const 팀 = (p) => p.evaluate(() => [...document.querySelectorAll(".rec-team-row")].map((r) => [...r.querySelectorAll(".rec-pchip")].map((c) => c.dataset.player)));

// ── 1~5) 처음부터 끝까지 ──
{
  const { p, ctx } = await 열기();
  const 시작 = await p.evaluate(() => {
    const r = (s) => document.querySelector(s)?.getBoundingClientRect();
    return { 연습: !!r("#rec-practice"), 이팀: r("#rec-use-draft")?.bottom, 연습단추: r("#rec-practice")?.height };
  });
  확인(시작.연습 && 시작.이팀 <= 844, `시작 화면에 '1분 연습' · '이 팀으로 시작' 은 첫 화면 안(아래 끝 ${Math.round(시작.이팀)}px)`);
  const 전 = await 저장(p);

  await 눌러(p, "#rec-practice");
  let d = await 띠(p);
  const 아래줄 = await p.evaluate(() => !!document.getElementById("rec-finish") || !!document.getElementById("rec-scrap"));
  확인(d?.단계 === "연습 1/8" && !아래줄, `연습을 켜면 "${d?.단계}" · 결과 보기 / 기록 버리기 없음`);

  const 맞음 = await p.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    return { 기록줄: Math.round(r(".rec-log").bottom), 성공: Math.round(r(".rec-act").bottom), 그만: Math.round(r("#rec-pr-stop").height) };
  });
  확인(맞음.기록줄 <= 844 && 맞음.그만 >= 44, `연습 중에도 한 화면 — 되돌리기 줄 아래 끝 ${맞음.기록줄}px (844 안) · 그만 단추 높이 ${맞음.그만}px`);

  const [화이트, 퍼플] = await 팀(p);
  await p.click(".rec-bench summary"); await 쉬기(p);
  const 벤치 = await p.evaluate(() => [...document.querySelectorAll(".rec-sub")].map((x) => x.dataset.in));
  await p.click(".rec-bench summary"); await 쉬기(p);

  // 3) 틀리게 — 시킨 건 2점 성공인데 실패를 적는다
  await 코트(p, 0.5, 0.85); await 눌러(p, 칩(화이트[0])); await 눌러(p, "#rec-miss");
  d = await 띠(p);
  const 틀림 = d.틀림 && d.단계 === "연습 1/8";
  const 틀림아래 = d.아래끝;
  await 눌러(p, "#rec-undo");
  d = await 띠(p);
  확인(틀림 && !d.틀림 && d.단계 === "연습 1/8" && 틀림아래 <= 844,
    `시킨 것과 다르게 적으면 "다른 게 적혔어"(되돌리기 줄 아래 끝 ${틀림아래}px) → 되돌리기로 지우면 사라지고 1단계 그대로`);

  // 4) 여덟 단계를 시킨 대로
  const 단계들 = [
    ["2점 성공", async () => { await 코트(p, 0.5, 0.85); await 눌러(p, 칩(화이트[0])); await 눌러(p, "#rec-made"); }],
    ["어시 (\"어시?\" 칩)", async () => { await 눌러(p, 칩(화이트[1])); }],
    ["3점 실패", async () => { await 코트(p, 0.02, 0.95); await 눌러(p, 칩(퍼플[0])); await 눌러(p, "#rec-miss"); }],
    ["수비 리바", async () => { await 눌러(p, "#rec-reb-d"); await 눌러(p, 칩(화이트[2])); }],
    ["스틸", async () => { await 눌러(p, '[data-spot="stl"]'); await 눌러(p, 칩(퍼플[1])); }],
    ["되돌리기", async () => { await 눌러(p, "#rec-undo"); }],
    ["교체", async () => { await 눌러(p, ".rec-bench summary"); await 눌러(p, `.rec-sub[data-in="${벤치[0]}"]`); await 눌러(p, 칩(화이트[3])); }],
    ["쿼터", async () => { await 눌러(p, "#rec-q"); await 눌러(p, "#rec-qc-ok"); }],
  ];
  const 지나감 = [];
  let 가장아래 = 0;
  for (const [i, [이름, 하기]] of 단계들.entries()) {
    const 앞 = await 띠(p);
    await 하기();
    const 뒤 = await 띠(p);
    가장아래 = Math.max(가장아래, 앞.아래끝, 뒤.아래끝);
    const 기대 = i + 1 < 단계들.length ? `연습 ${i + 2}/8` : "연습 끝";
    지나감.push(`${이름} ${뒤.단계 === 기대 && !뒤.틀림 ? "✓" : `✗(${앞.단계} → ${뒤.단계}${뒤.틀림 ? " · 틀림" : ""})`}`);
  }
  d = await 띠(p);
  확인(가장아래 <= 844, `여덟 단계 내내 되돌리기 줄이 한 화면 안 — 가장 아래 ${가장아래}px`);
  확인(지나감.every((x) => x.includes("✓")) && d.단계 === "연습 끝" && d.단추 === "끝내기", `여덟 단계를 시킨 대로 누르면 하나씩 넘어감: ${지나감.join(" · ")}`);

  // 5) 진짜 기록은 그대로
  const 중 = await 저장(p);
  확인(중[0] === 전[0] && 중[0] === null && 중[1] === 전[1], `연습하는 동안 세션(${중[0]}) · 보관함(${JSON.parse(중[1]).length}경기) 그대로`);
  await 눌러(p, "#rec-pr-stop");
  const 끝 = await p.evaluate(() => ({ 시작화면: !!document.getElementById("rec-practice"), 띠: !!document.querySelector(".rec-practice") }));
  const 뒤 = await 저장(p);
  확인(끝.시작화면 && !끝.띠 && 뒤[0] === null && 뒤[1] === 전[1], "끝내기를 누르면 시작 화면 · 저장된 것 없음");
  await ctx.close();
}

// ── 중간에 그만 · 홈으로 나갔다 오기 ──
{
  const { p, ctx } = await 열기();
  await 눌러(p, "#rec-practice");
  const [화이트] = await 팀(p);
  await 코트(p, 0.5, 0.85); await 눌러(p, 칩(화이트[0])); await 눌러(p, "#rec-made");
  await 눌러(p, "#rec-pr-stop");
  const 그만 = await p.evaluate(() => !!document.getElementById("rec-practice") && localStorage.getItem("spirit-record-session") === null);
  await 눌러(p, "#rec-practice");
  await 코트(p, 0.5, 0.85); await 눌러(p, 칩(화이트[0])); await 눌러(p, "#rec-made");
  await p.click(".rec-exit"); await p.waitForTimeout(300);
  await p.goto(`${URL}/index.html#/record`); await p.waitForTimeout(500);
  const 다시 = await p.evaluate(() => !!document.getElementById("rec-practice") && !document.querySelector(".rec-practice") && localStorage.getItem("spirit-record-session") === null);
  확인(그만 && 다시, "중간에 그만 · 홈으로 나갔다 와도 시작 화면 · 연습 기록은 안 남음");
  await ctx.close();
}

// ── 6) 띠 글씨 명암비 ──
for (const theme of ["dark", "light"]) {
  const { p, ctx } = await 열기(theme);
  await 눌러(p, "#rec-practice");
  const [화이트] = await 팀(p);
  await 코트(p, 0.5, 0.85); await 눌러(p, 칩(화이트[1])); await 눌러(p, "#rec-made");   // 틀리게 — 틀림 줄도 재려고
  const r = await p.evaluate(() => {
    const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
    const L = (c) => { const [x, y, z] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
    const 바탕 = L(rgb(getComputedStyle(document.querySelector(".rec-practice")).backgroundColor));
    const 대비 = (s) => { const [a, c] = [L(rgb(getComputedStyle(document.querySelector(s)).color)), 바탕].sort((m, n) => n - m); return +((a + 0.05) / (c + 0.05)).toFixed(2); };
    return { 단계: 대비(".rec-pr-step"), 틀림: 대비(".rec-pr-oops") };
  });
  await 눌러(p, "#rec-undo");
  r.말 = await p.evaluate(() => {
    const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
    const L = (c) => { const [x, y, z] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
    const [a, c] = [L(rgb(getComputedStyle(document.querySelector(".rec-pr-say")).color)), L(rgb(getComputedStyle(document.querySelector(".rec-practice")).backgroundColor))].sort((m, n) => n - m);
    return +((a + 0.05) / (c + 0.05)).toFixed(2);
  });
  확인(Math.min(r.단계, r.말, r.틀림) >= 4.5, `${theme === "dark" ? "어두운" : "밝은"} 테마 띠 명암비 — 단계 ${r.단계} · 할 일 ${r.말} · 틀림 ${r.틀림}`);
  await ctx.close();
}

확인(errs.length === 0, `자바스크립트 오류 ${errs.length}건${errs.length ? " — " + errs[0] : ""}`);
console.log(ok ? "\n✅ 전부 통과" : "\n❌ 실패");
await b.close(); process.exit(ok ? 0 : 1);
