// 기록 화면 — 다음에 올 것을 미리 띄워 누르는 횟수를 줄인다(js/record.js, 12/29 A2).
//
// 1) 슛 실패를 적으면 곧바로 '공격 리바 / 수비 리바' 단추가 뜬다 — '리바' 를 찾아 누를
//    필요가 없다. 실패 + 리바 = 코트 · 선수 · ✗ · 수비 · 선수 5번(전에는 6번).
//    코트를 누르면(다음 슛) 묻던 것은 접힌다.
// 2) 슛 성공을 적으면 3초 동안 같은 팀 다른 선수에게 "어시?" 가 붙는다. 누르면 어시.
//    성공 + 어시 = 코트 · 선수 · ✓ · 선수 4번(전에는 5번).
//    상대 팀 · 슛한 사람 · 코트를 누르거나 3초가 지나면 묻지 않은 것처럼 평소대로.
// 3) "어시?" 꼬리표 명암비(두 테마 4.5) · 꼬리표가 붙어도 칩 크기 그대로.
import { chromium } from "playwright";
import { URL } from "../lib.mjs";

let ok = true;
const 확인 = (맞음, 말) => { if (!맞음) ok = false; console.log(`${맞음 ? "✅" : "❌"} ${말}`); };
const b = await chromium.launch();
const errs = [];

async function 열기(theme = "dark") {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${URL}/index.html#/`); await p.waitForTimeout(300);
  await p.evaluate(async (theme) => {
    localStorage.setItem("spirit-theme", theme);
    const { ROSTER } = await import("./js/roster.js");
    const sel = ROSTER.slice(0, 10).map((x) => x.name);
    const asg = {}; sel.forEach((n, i) => (asg[n] = i % 2));
    localStorage.setItem("spirit-team-builder-draft", JSON.stringify({ teamCount: 2, gameDate: "2026-10-18", selected: sel, assignments: asg }));
  }, theme);
  await p.goto(`${URL}/index.html?s=${Math.random()}#/record`); await p.waitForTimeout(600);
  await p.click("#rec-use-draft"); await p.waitForTimeout(500);
  return { p, ctx };
}
let 누름 = 0;
const 눌러 = async (p, sel) => { 누름++; await p.click(sel); await p.waitForTimeout(120); };
const 코트 = async (p) => {
  누름++;
  const r = await p.evaluate(() => { const b = document.getElementById("rec-court-svg").getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height * 0.6]; });
  await p.mouse.click(...r); await p.waitForTimeout(120);
};
const 칩 = (이름) => `.rec-pchip[data-player="${이름}"]`;
const 사건들 = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("spirit-record-session") || "null")?.games?.[0]?.events || []);
const 팀 = (p) => p.evaluate(() => [...document.querySelectorAll(".rec-team-row")].map((r) => [...r.querySelectorAll(".rec-pchip")].map((c) => c.dataset.player)));
const 묻는칩 = (p) => p.evaluate(() => [...document.querySelectorAll(".rec-pchip.is-ast-ask")].map((c) => c.dataset.player));

// ── 1) 실패 → 리바 ──
{
  const { p, ctx } = await 열기();
  const [화이트, 퍼플] = await 팀(p);
  누름 = 0;
  await 코트(p); await 눌러(p, 칩(화이트[0])); await 눌러(p, "#rec-miss");
  const 뜸 = await p.evaluate(() => ({ 공: !!document.getElementById("rec-reb-o"), 수: !!document.getElementById("rec-reb-d"), 성공단추: !!document.getElementById("rec-made") }));
  확인(뜸.공 && 뜸.수 && !뜸.성공단추, "슛 실패를 적으면 곧바로 공격 · 수비 리바 단추가 뜸");
  await p.waitForTimeout(2100);
  const 안내 = await p.evaluate(() => document.querySelector(".rec-tip").textContent.trim());
  확인(안내.startsWith("리바운드 — 공격이야 수비야?"), `띠가 사라지면 안내 "${안내}"`);
  await 눌러(p, "#rec-reb-d"); await 눌러(p, 칩(퍼플[2]));
  const e = (await 사건들(p)).at(-1);
  확인(e?.type === "rebD" && e.player === 퍼플[2] && 누름 === 5, `실패 + 수비 리바 ${누름}번에 적힘 (${e?.type} · ${e?.player})`);
  // 실패 뒤 리바 없이 바로 다음 슛 — 코트를 누르면 접힘
  await 코트(p); await 눌러(p, 칩(퍼플[0])); await 눌러(p, "#rec-miss");
  await 코트(p);
  const 접힘 = await p.evaluate(() => ({ 공: !!document.getElementById("rec-reb-o"), 성공단추: !!document.getElementById("rec-made") }));
  확인(!접힘.공 && 접힘.성공단추, "실패 뒤 코트를 누르면(다음 슛) 리바 묻기는 접힘");
  await ctx.close();
}

// ── 2) 성공 → 어시 ──
{
  const { p, ctx } = await 열기();
  const [화이트, 퍼플] = await 팀(p);
  누름 = 0;
  await 코트(p); await 눌러(p, 칩(화이트[0])); await 눌러(p, "#rec-made");
  const 묻는 = await 묻는칩(p);
  확인(묻는.join() === 화이트.slice(1).join(), `성공 직후 "어시?" 가 붙은 칩: ${묻는.join(", ")} (같은 팀 4명, 슛한 사람 · 상대 팀 빼고)`);
  await 눌러(p, 칩(화이트[3]));
  const e = (await 사건들(p)).at(-1);
  const 띠 = await p.evaluate(() => document.getElementById("rec-confirm")?.innerText.replace(/\s+/g, " ").trim() || "");
  확인(e?.type === "ast" && e.player === 화이트[3] && 누름 === 4 && (await 묻는칩(p)).length === 0,
    `성공 + 어시 ${누름}번에 적힘 (${e?.type} · ${e?.player}) · 띠 "${띠}"`);

  // 상대 팀을 누르면 어시가 아니라 평소처럼 고르기
  await 코트(p); await 눌러(p, 칩(화이트[1])); await 눌러(p, "#rec-made");
  const 전 = (await 사건들(p)).length;
  await 눌러(p, 칩(퍼플[0]));
  const 상대 = await p.evaluate(() => ({ 고름: document.querySelector(".rec-pchip.is-armed")?.dataset.player, 묻기: document.querySelectorAll(".rec-pchip.is-ast-ask").length }));
  확인((await 사건들(p)).length === 전 && 상대.고름 === 퍼플[0] && 상대.묻기 === 0, `성공 직후 상대 팀(${퍼플[0]})을 누르면 어시 없이 그 선수를 고름`);
  await 눌러(p, 칩(퍼플[0]));   // 고른 것 풀기

  // 슛한 사람을 누르면 어시가 아님
  await 코트(p); await 눌러(p, 칩(화이트[2])); await 눌러(p, "#rec-made");
  const 전2 = (await 사건들(p)).length;
  await 눌러(p, 칩(화이트[2]));
  확인((await 사건들(p)).length === 전2 && (await p.evaluate(() => document.querySelector(".rec-pchip.is-armed")?.dataset.player)) === 화이트[2],
    "슛한 사람을 누르면 어시 없이 그 선수를 고름");
  await 눌러(p, 칩(화이트[2]));

  // 코트를 누르면 접힘
  await 코트(p); await 눌러(p, 칩(화이트[0])); await 눌러(p, "#rec-made");
  await 코트(p);
  확인((await 묻는칩(p)).length === 0, "성공 직후 코트를 누르면 어시 묻기가 접힘");
  await 코트(p);   // 눌러 둔 자리 지우기(다시 누르면 자리만 바뀜)

  // 3초가 지나면 사라짐
  await p.evaluate(() => document.querySelector(".rec-pchip").click());   // 고르기 상태 정리용 — 아래에서 다시 시작
  await p.evaluate(() => document.querySelector(".rec-pchip.is-armed")?.click());
  await 코트(p); await 눌러(p, 칩(퍼플[1])); await 눌러(p, "#rec-made");
  const 처음 = (await 묻는칩(p)).length;
  await p.waitForTimeout(3300);
  확인(처음 === 4 && (await 묻는칩(p)).length === 0, `"어시?" 는 3초 뒤 사라짐 (${처음} → ${(await 묻는칩(p)).length})`);
  await ctx.close();
}

// ── 3) 꼬리표 명암비 · 칩 크기 ──
for (const theme of ["dark", "light"]) {
  const { p, ctx } = await 열기(theme);
  const [화이트] = await 팀(p);
  const 크기전 = await p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }, 칩(화이트[1]));
  await 코트(p); await 눌러(p, 칩(화이트[0])); await 눌러(p, "#rec-made");
  const r = await p.evaluate((s) => {
    const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
    const L = (c) => { const [x, y, z] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
    const tag = document.querySelector(".rec-pchip.is-ast-ask .ast-ask");
    const [a, bb] = [L(rgb(getComputedStyle(tag).color)), L(rgb(getComputedStyle(tag).backgroundColor))].sort((m, n) => n - m);
    const c = document.querySelector(s).getBoundingClientRect();
    return { 대비: +((a + 0.05) / (bb + 0.05)).toFixed(2), 크기: [Math.round(c.width), Math.round(c.height)] };
  }, 칩(화이트[1]));
  확인(r.대비 >= 4.5 && r.크기.join() === 크기전.join(), `${theme === "dark" ? "어두운" : "밝은"} 테마 "어시?" 명암비 ${r.대비} · 칩 ${크기전.join("×")} → ${r.크기.join("×")}`);
  await ctx.close();
}

확인(errs.length === 0, `자바스크립트 오류 ${errs.length}건${errs.length ? " — " + errs[0] : ""}`);
console.log(ok ? "\n✅ 전부 통과" : "\n❌ 실패");
await b.close(); process.exit(ok ? 0 : 1);
