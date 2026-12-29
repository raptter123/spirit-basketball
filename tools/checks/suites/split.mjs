// 나눠 적기 — 폰 두 대가 팀 하나씩 맡아 적고, 끝나고 글자 복사 → 카톡 → 붙여넣기로
// 한 경기로 합친다(js/record.js 나눔글 · 나눔합치기, 12/29 B1).
//
// 1) 시작 화면 '폰 두 대로 나눠 적어요?' — 혼자 다 / 화이트만 / 퍼플만. 고르면 안내 한 줄.
//    '이 팀으로 시작' 은 여전히 첫 화면 안.
// 2) 맡은 팀만: 그 팀 칩 · 벤치만 보이고, 다른 팀 점수는 "–"(이 폰이 모르는 값).
//    쿼터 끝 점수 확인도 맡은 팀만 묻는다.
// 3) 두 폰(서로 다른 저장소)이 번갈아 적고, B 가 '기록 복사' → A 가 붙여넣어 '합치기'.
//    점수 · 선수 기록 · 쿼터(A 의 쿼터 넘김을 따름) · 교체(+/-)가 한 폰이 다 적은 것과 같다.
// 4) 잘못 붙여넣으면(아무 글 · 같은 팀 글 · 잘린 글) 알맞은 말을 띄우고 안 합친다.
// 5) 압축을 못 하는 브라우저가 만든 글(혼기록J)도 합쳐진다.
// 6) '혼자 다' 면 지금과 똑같다(두 팀 다 보이고 합치기 칸 없음).
import { chromium } from "playwright";
import { URL } from "../lib.mjs";

let ok = true;
const 확인 = (맞음, 말) => { if (!맞음) ok = false; console.log(`${맞음 ? "✅" : "❌"} ${말}`); };
const b = await chromium.launch();
const errs = [];

async function 폰(theme = "dark") {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ["clipboard-read", "clipboard-write"] });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${URL}/index.html#/`); await p.waitForTimeout(300);
  await p.evaluate(async (theme) => {
    localStorage.setItem("spirit-theme", theme);
    localStorage.removeItem("spirit-record-session");
    localStorage.removeItem("spirit-record-games");
    const { ROSTER } = await import("./js/roster.js");
    const sel = ROSTER.slice(0, 12).map((x) => x.name);
    const asg = {}; sel.forEach((n, i) => (asg[n] = i % 2));
    localStorage.setItem("spirit-team-builder-draft", JSON.stringify({ teamCount: 2, gameDate: "2026-12-27", selected: sel, assignments: asg }));
  }, theme);
  await p.goto(`${URL}/index.html?s=${Math.random()}#/record`); await p.waitForTimeout(600);
  return { p, ctx };
}
const 쉬기 = (p, ms = 150) => p.waitForTimeout(ms);
const 눌러 = async (p, sel) => { await p.click(sel); await 쉬기(p); };
const 코트 = async (p, fx, fy) => {
  const r = await p.evaluate(([fx, fy]) => { const b = document.getElementById("rec-court-svg").getBoundingClientRect(); return [b.left + b.width * fx, b.top + b.height * fy]; }, [fx, fy]);
  await p.mouse.click(...r); await 쉬기(p);
};
const 칩 = (이름) => `.rec-pchip[data-player="${이름}"]`;
const 보이는팀 = (p) => p.evaluate(() => [...document.querySelectorAll(".rec-team-row .rec-team-tag")].map((x) => x.textContent.trim()));
const 점수 = (p) => p.evaluate(() => [...document.querySelectorAll(".rec-score b")].map((x) => x.textContent.trim()));
const 경기 = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("spirit-record-session") || "null")?.games?.[0]);
// 2점(골밑) · 3점(왼쪽 코너 밖)
const 슛 = async (p, 누구, 점, 들어감) => {
  await 코트(p, 점 === 3 ? 0.02 : 0.5, 점 === 3 ? 0.95 : 0.85);
  await 눌러(p, 칩(누구)); await 눌러(p, 들어감 ? "#rec-made" : "#rec-miss");
  if (들어감) await 쉬기(p, 3100);   // "어시?" 가 다음 것에 끼지 않게
};
const 쿼터 = async (p) => { await 눌러(p, "#rec-q"); await 눌러(p, "#rec-qc-ok"); };

// ── 1) 시작 화면 ──
const A = await 폰();
{
  const r = await A.p.evaluate(() => ({
    줄: !document.getElementById("rec-split")?.hidden,
    단추: [...document.querySelectorAll(".rec-sbtn")].map((x) => `${x.textContent.trim()}${x.classList.contains("is-on") ? "*" : ""}`),
    높이: Math.min(...[...document.querySelectorAll(".rec-sbtn")].map((x) => x.getBoundingClientRect().height)),
  }));
  확인(r.줄 && r.단추.join() === "혼자 다*,화이트만,퍼플만" && r.높이 >= 44, `시작 화면에 '폰 두 대로 나눠 적어요?' ${r.단추.join(" / ")} · 단추 높이 ${Math.round(r.높이)}px`);
  await 눌러(A.p, '.rec-sbtn[data-split="0"]');
  const 안내 = await A.p.evaluate(() => ({ 말: document.getElementById("rec-split-say").textContent.replace(/\s+/g, " ").trim(),
    시작: Math.round(document.getElementById("rec-use-draft").getBoundingClientRect().bottom) }));
  확인(안내.말.startsWith("이 폰은 화이트만 적어요") && 안내.시작 <= 844, `화이트만을 고르면 "${안내.말}" · '이 팀으로 시작' 아래 끝 ${안내.시작}px`);
  await 눌러(A.p, "#rec-use-draft");
}
const B = await 폰();
await 눌러(B.p, '.rec-sbtn[data-split="1"]');
await 눌러(B.p, "#rec-use-draft");

// ── 2) 맡은 팀만 ──
const 화이트 = await A.p.evaluate(() => [...document.querySelectorAll(".rec-pchip")].map((c) => c.dataset.player));
const 퍼플 = await B.p.evaluate(() => [...document.querySelectorAll(".rec-pchip")].map((c) => c.dataset.player));
{
  const a = { 팀: await 보이는팀(A.p), 점수: await 점수(A.p), 벤치: await A.p.evaluate(() => document.querySelector(".rec-bench summary")?.textContent.trim()) };
  const bb = { 팀: await 보이는팀(B.p), 점수: await 점수(B.p) };
  확인(a.팀.join() === "화이트" && bb.팀.join() === "퍼플" && 화이트.length === 5 && 퍼플.length === 5 && a.벤치 === "벤치 1명 · 교체",
    `폰 A 는 화이트 칩 ${화이트.length}개만 · 폰 B 는 퍼플 칩 ${퍼플.length}개만 · 벤치도 맡은 팀만("${a.벤치}")`);
  확인(a.점수.join(" : ") === "0 : –" && bb.점수.join(" : ") === "– : 0", `다른 팀 점수는 모름 — A "${a.점수.join(" : ")}" · B "${bb.점수.join(" : ")}"`);
}

// ── 3) 번갈아 적기 ──
// 1쿼터: A 화이트 2점 성공 + 어시, B 퍼플 3점 성공, A 화이트 3점 실패, B 퍼플 수비 리바
await 코트(A.p, 0.5, 0.85); await 눌러(A.p, 칩(화이트[0])); await 눌러(A.p, "#rec-made"); await 눌러(A.p, 칩(화이트[1]));
await 슛(B.p, 퍼플[0], 3, true);
await 슛(A.p, 화이트[2], 3, false);
await 눌러(B.p, '[data-spot="reb"]'); await 눌러(B.p, "#rec-reb-d"); await 눌러(B.p, 칩(퍼플[1]));
// A 가 쿼터를 넘긴 뒤에 B 가 적은 것은 2쿼터 — B 는 쿼터를 늦게 넘긴다(그사이 B 의 스틸은 B 폰에선 1쿼터)
await 눌러(A.p, "#rec-q");
const 쿼터창 = await A.p.evaluate(() => [...document.querySelectorAll(".rec-qc-team span")].map((x) => x.textContent.trim()));
확인(쿼터창.join() === "화이트", `쿼터 끝 점수 확인은 맡은 팀만 묻는다 (${쿼터창.join(", ")})`);
await 눌러(A.p, "#rec-qc-ok");
await 눌러(B.p, '[data-spot="stl"]'); await 눌러(B.p, 칩(퍼플[2]));
await 쿼터(B.p);
// 2쿼터: B 교체(벤치 → 퍼플[3] 나감) 뒤 들어온 사람 3점, A 화이트 2점
await 눌러(B.p, ".rec-bench summary"); await 눌러(B.p, ".rec-sub"); await 눌러(B.p, 칩(퍼플[3]));
const 들어간 = (await 경기(B.p)).events.at(-1).player;
await 슛(B.p, 들어간, 3, true);
await 슛(A.p, 화이트[3], 2, true);
await 눌러(A.p, "#rec-finish"); await 눌러(B.p, "#rec-finish");

// ── 4) 합치기 ──
{
  const 칸 = await A.p.evaluate(() => !!document.getElementById("rec-split-merge") && document.querySelector(".rec-final")?.textContent.replace(/\s+/g, " ").trim());
  확인(!!칸 && 칸.includes("4 : –"), `합치기 전 결과 화면: "${칸}" · 합치기 칸 있음`);

  // 잘못 붙여넣기 세 가지
  const 틀림 = async (글) => {
    await A.p.fill("#rec-split-in", 글); await 눌러(A.p, "#rec-split-merge");
    return A.p.evaluate(() => document.getElementById("rec-split-err").textContent.trim());
  };
  await 눌러(A.p, "#rec-split-copy");
  const A글 = await A.p.evaluate(() => navigator.clipboard.readText());
  const 말1 = await 틀림("안녕 오늘 수고했어");
  const 말2 = await 틀림(A글);
  const 잘림 = A글.slice(0, A글.length - 40);
  const 말3 = await 틀림(잘림);
  const 그대로 = (await 경기(A.p)).events.length;
  확인(말1.startsWith("받은 글에서 기록을 못 찾았어요") && 말2.startsWith("둘 다 화이트 기록이에요") && 말3.startsWith("글이 중간에 잘렸거나") && 그대로 === 5,
    `잘못 붙여넣으면 안 합침 — 아무 글 "${말1.slice(0, 17)}…" · 같은 팀 "${말2.slice(0, 13)}…" · 잘린 글 "${말3.slice(0, 14)}…" (A 기록 ${그대로}개 그대로)`);

  await 눌러(B.p, "#rec-split-copy");
  const B글 = await B.p.evaluate(() => navigator.clipboard.readText());
  const 줄 = B글.split("\n");
  확인(줄.length === 3 && 줄[0] === "🏀 퍼플 기록 4개 (2026-12-27)" && /^혼기록Z:[A-Za-z0-9_-]+$/.test(줄[2]),
    `B 의 '기록 복사' 글: "${줄[0]}" · 셋째 줄 혼기록Z: ${줄[2].length - 8}자 (전체 ${B글.length}자)`);
  // 카톡이 긴 줄을 꺾어 붙여도 읽혀야 한다
  const 꺾음 = B글.replace(/(혼기록Z:)(.{30})(.{30})/, "$1$2\n$3 ");
  await A.p.fill("#rec-split-in", 꺾음); await 눌러(A.p, "#rec-split-merge");
  const r = await A.p.evaluate(() => ({
    말: document.querySelector(".rec-split-done")?.textContent.trim(),
    점수: document.querySelector(".rec-final")?.textContent.replace(/\s+/g, " ").trim(),
    칸: !!document.getElementById("rec-split-merge"),
  }));
  확인(r.말 === "✓ 퍼플 기록 4개를 합쳤어요" && r.점수 === "화이트 4 : 6 퍼플" && !r.칸,
    `줄이 꺾인 글도 합쳐짐: "${r.말}" · "${r.점수}" · 합치기 칸은 사라짐`);

  const g = await 경기(A.p);
  const 퍼플것 = g.events.filter((e) => e.team === 1);
  const 쿼터들 = 퍼플것.map((e) => `${e.type}:${e.q}`).join(" ");
  확인(퍼플것.map((e) => e.q).join() === "1,1,2,2,2" && g.events.every((e, i, a) => !i || a[i - 1].t <= e.t),
    `퍼플 기록 쿼터는 A 의 쿼터 넘김을 따름 (${쿼터들}) · 시각 순서로 정렬`);
  const 보관 = await A.p.evaluate(() => JSON.parse(localStorage.getItem("spirit-record-games") || "[]"));
  확인(보관.length === 1 && 보관[0].events.length === 10 && 보관[0].맡음 === undefined, `보관함에도 합친 경기 (기록 ${보관[0]?.events.length}개)`);

  // 한 폰이 다 적은 것과 같은가 — 박스스코어 · +/- 를 사이트 셈으로 견준다
  const 견줌 = await A.p.evaluate(async (g) => {
    const { boxScore } = await import("./js/record.js");
    const { plusMinus } = await import("./js/record-stats.js");
    const 한폰 = { ...g, teams: g.teams.map((t) => ({ ...t })) };
    const 줄 = boxScore(g).filter((r) => r.pts || r.reb || r.ast || r.stl).map((r) => `${r.name}:${r.pts}/${r.reb}/${r.ast}/${r.stl}`);
    const pm = plusMinus(한폰);
    return { 줄, pm };
  }, g);
  const pm = (n, t) => 견줌.pm[`${t}|${n}`];
  확인(pm(퍼플[3], 1) === 1 && pm(들어간, 1) === 1 && pm(퍼플[0], 1) === 2,
    `교체가 +/- 에 맞게 들어감 — 나간 ${퍼플[3]} ${pm(퍼플[3], 1)} · 들어온 ${들어간} ${pm(들어간, 1)} · 끝까지 뛴 ${퍼플[0]} ${pm(퍼플[0], 1)}`);
  console.log(`   박스스코어: ${견줌.줄.join(" · ")}`);
}

// ── 5) 압축 못 하는 브라우저 글 ──
{
  const C = await 폰(); const D = await 폰();
  await 눌러(C.p, '.rec-sbtn[data-split="0"]'); await 눌러(C.p, "#rec-use-draft");
  await 눌러(D.p, '.rec-sbtn[data-split="1"]'); await 눌러(D.p, "#rec-use-draft");
  const [w] = await C.p.evaluate(() => [...document.querySelectorAll(".rec-pchip")].map((c) => c.dataset.player));
  const [pp] = await D.p.evaluate(() => [...document.querySelectorAll(".rec-pchip")].map((c) => c.dataset.player));
  await 슛(C.p, w, 2, true); await 슛(D.p, pp, 3, true);
  await 눌러(C.p, "#rec-finish"); await 눌러(D.p, "#rec-finish");
  await D.p.evaluate(() => { delete window.CompressionStream; });
  await 눌러(D.p, "#rec-split-copy");
  const 글 = await D.p.evaluate(() => navigator.clipboard.readText());
  await C.p.fill("#rec-split-in", 글); await 눌러(C.p, "#rec-split-merge");
  const 점 = await C.p.evaluate(() => document.querySelector(".rec-final")?.textContent.replace(/\s+/g, " ").trim());
  확인(글.includes("혼기록J:") && 점 === "화이트 2 : 3 퍼플", `압축을 못 하는 브라우저 글(혼기록J, ${글.length}자)도 합쳐짐 — "${점}"`);
  await C.ctx.close(); await D.ctx.close();
}

// ── 6) 혼자 다 ──
{
  const E = await 폰();
  await 눌러(E.p, "#rec-use-draft");
  const 팀 = await 보이는팀(E.p);
  await 눌러(E.p, "#rec-finish");
  const 칸 = await E.p.evaluate(() => !!document.getElementById("rec-split-merge"));
  const g = await 경기(E.p);
  확인(팀.join() === "화이트,퍼플" && !칸 && g.맡음 === undefined, `'혼자 다' 면 지금과 같음 — 두 팀 다 보이고 합치기 칸 없음`);
  await E.ctx.close();
}

// ── 글씨 명암비 (합치기 칸 오류 · 합침 알림) ──
for (const theme of ["dark", "light"]) {
  const F = await 폰(theme);
  await 눌러(F.p, '.rec-sbtn[data-split="1"]'); await 눌러(F.p, "#rec-use-draft"); await 눌러(F.p, "#rec-finish");
  await F.p.fill("#rec-split-in", "x"); await 눌러(F.p, "#rec-split-merge");
  const r = await F.p.evaluate(() => {
    const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number);
    const L = (c) => { const [x, y, z] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * x + 0.7152 * y + 0.0722 * z; };
    const 바탕 = (el) => { while (el) { const c = getComputedStyle(el).backgroundColor; if (!/rgba\(.*, 0\)$/.test(c) && c !== "transparent") return c; el = el.parentElement; } return "rgb(255,255,255)"; };
    const 대비 = (el) => { const [a, c] = [L(rgb(getComputedStyle(el).color)), L(rgb(바탕(el)))].sort((m, n) => n - m); return +((a + 0.05) / (c + 0.05)).toFixed(2); };
    const 알림 = document.createElement("p"); 알림.className = "rec-split-done"; 알림.textContent = "✓ 시험"; document.querySelector(".rec-done").prepend(알림);
    return { 오류: 대비(document.getElementById("rec-split-err")), 알림: 대비(알림) };
  });
  확인(r.오류 >= 4.5 && r.알림 >= 4.5, `${theme === "dark" ? "어두운" : "밝은"} 테마 명암비 — 합치기 오류 ${r.오류} · 합침 알림 ${r.알림}`);
  await F.ctx.close();
}

await A.ctx.close(); await B.ctx.close();
확인(errs.length === 0, `자바스크립트 오류 ${errs.length}건${errs.length ? " — " + errs[0] : ""}`);
console.log(ok ? "\n✅ 전부 통과" : "\n❌ 실패");
await b.close(); process.exit(ok ? 0 : 1);
