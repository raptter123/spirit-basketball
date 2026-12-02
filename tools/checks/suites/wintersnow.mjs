// 겨울 홈 화면의 눈(js/winter.js) — 언제 · 어디서 · 누구에게 보이는가.
//
// 1) 12/1 ~ 2월 말에만(11/30 · 3/1 에는 없음). 2028 년 2/29 도 겨울.
// 2) 홈에서만 — 일정 · 기록 화면으로 가면 사라진다.
// 3) 눌리지 않는다 — 눈이 덮은 자리의 단추가 그대로 눌린다.
// 4) '동작 줄이기' 를 켠 폰에서는 안 보인다.
// 5) 두 테마에서 눈 색이 바탕과 다르다(밝은 테마의 크림 바탕에 흰 눈이면 안 보인다).
// 6) 눈은 글씨 · 카드 뒤 — 눈을 멈춰 놓고 켬 · 끔 그림을 맞대면 카드 그림은 같다.
import { chromium } from "playwright";
import { URL } from "../lib.mjs";

let ok = true;
const 확인 = (맞음, 말) => { if (!맞음) ok = false; console.log(`${맞음 ? "✅" : "❌"} ${말}`); };
const b = await chromium.launch();
const errs = [];

async function 열기(시각, { 길 = "#/", theme = "dark", motion = "no-preference" } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Asia/Seoul", reducedMotion: motion });
  await ctx.addInitScript((t) => { try { localStorage.setItem("spirit-theme", t); } catch (e) { /* */ } }, theme);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errs.push(e.message));
  await p.clock.install({ time: new Date(시각) });
  await p.goto(`${URL}/index.html${길}`); await p.waitForTimeout(500);
  return { p, ctx };
}
const 눈 = (p) => p.evaluate(() => {
  const s = document.querySelector(".home-snow");
  if (!s) return { 있음: false };
  const i = s.querySelector("i");
  return { 있음: true, 개수: s.querySelectorAll("i").length, 보임: getComputedStyle(s).display !== "none",
    눌림: getComputedStyle(s).pointerEvents, 움직임: getComputedStyle(i).animationName, 색: getComputedStyle(i).backgroundColor,
    바탕: getComputedStyle(document.body).backgroundColor };
});

for (const [시각, 기대] of [["2026-11-30T12:00:00+09:00", false], ["2026-12-01T09:00:00+09:00", true], ["2027-01-15T12:00:00+09:00", true],
  ["2027-02-28T22:00:00+09:00", true], ["2027-03-01T09:00:00+09:00", false], ["2028-02-29T12:00:00+09:00", true]]) {
  const { p, ctx } = await 열기(시각);
  const r = await 눈(p);
  확인(r.있음 === 기대 && (!기대 || (r.개수 === 18 && r.움직임 === "home-snow-fall")),
    `${시각.slice(0, 10)} 홈 — 눈 ${r.있음 ? `있음(${r.개수}개)` : "없음"}`);
  await ctx.close();
}

{
  const { p, ctx } = await 열기("2026-12-17T12:00:00+09:00");
  const r = await 눈(p);
  확인(r.눌림 === "none", `눈은 눌리지 않음(pointer-events ${r.눌림})`);
  // 눈이 덮은 자리의 단추 — 홈의 '팀 짜기' 를 눌러 화면이 바뀌나
  const 단추 = p.locator(".home-next-btns a").first();
  await 단추.click(); await p.waitForTimeout(400);
  const 길 = await p.evaluate(() => location.hash);
  확인(길 === "#/team-shuffle", `눈 너머 단추가 눌림 → ${길}`);
  확인(!(await 눈(p)).있음, "다른 화면(팀 편성)으로 가면 눈 없음");
  await p.evaluate(() => { location.hash = "#/record"; }); await p.waitForTimeout(400);
  확인(!(await 눈(p)).있음, "기록 화면에도 눈 없음");
  await p.evaluate(() => { location.hash = "#/"; }); await p.waitForTimeout(400);
  확인((await 눈(p)).있음, "홈으로 돌아오면 다시 눈");
  await ctx.close();
}

{
  const { p, ctx } = await 열기("2026-12-17T12:00:00+09:00", { motion: "reduce" });
  const r = await 눈(p);
  확인(r.있음 && !r.보임, "'동작 줄이기' 를 켜면 눈이 안 보임(display none)");
  await ctx.close();
}

{
  // 눈은 카드 뒤 — 눈을 세 순간에 멈춰 놓고, 눈을 켠 그림과 끈 그림이 카드마다 같은가.
  // 바탕(화면 전체)은 달라야 한다 — 눈이 아예 안 그려져서 같은 것이 아니라는 확인.
  const { p, ctx } = await 열기("2026-12-17T12:00:00+09:00");
  // 두 PNG 에서 16 단계(0 ~ 255)보다 더 다른 픽셀 수. 눈 점은 수십 단계를 바꾸고, 그림
  // 합성 때 단추 모서리 등에서 1 ~ 4 단계 흔들리는 픽셀(12/2 에 잼: 2개 · 최대 4)은 뺀다.
  const 비교 = await b.newPage();
  const 차이 = (a, c) => 비교.evaluate(async ([a, c]) => {
    const 읽기 = async (s) => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode();
      const k = new OffscreenCanvas(i.width, i.height).getContext("2d"); k.drawImage(i, 0, 0); return k.getImageData(0, 0, i.width, i.height).data; };
    const [x, y] = [await 읽기(a), await 읽기(c)];
    let n = 0;
    for (let j = 0; j < x.length; j += 4) if (Math.max(Math.abs(x[j] - y[j]), Math.abs(x[j + 1] - y[j + 1]), Math.abs(x[j + 2] - y[j + 2])) > 16) n++;
    return n;
  }, [a.toString("base64"), c.toString("base64")]);
  const 카드들 = await p.locator(".home-next, .home-card").all();
  let 다른카드 = 0, 잰카드 = 0, 바탕다름 = 0;
  const 다른픽셀 = [];
  for (const ms of [2000, 6000, 11000]) {
    await p.evaluate((ms) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ms; }), ms);
    // 카드 둥근 모서리(12px) 밖은 바탕이 비치므로 안쪽만 잘라 찍는다.
    const 안쪽 = async (c) => { const x = await c.boundingBox(); return x && x.y + x.height <= 844 ? { x: x.x + 12, y: x.y + 12, width: x.width - 24, height: x.height - 24 } : null; };
    const 찍기 = async () => Promise.all([p.screenshot(), ...카드들.map(async (c) => { const clip = await 안쪽(c); return clip ? p.screenshot({ clip }) : null; })]);
    const 켬 = await 찍기();
    // 눈 층을 숨기지(visibility) 않고 점 색만 투명하게 바꾼다. 층을 숨기면 CI(크로미움 소프트웨어
    // 그리기)에서 카드의 합성 방식이 바뀌어 글씨 테두리가 달라졌다(12/2: 21장 전부 다름).
    await p.evaluate(() => { const st = document.createElement("style"); st.id = "눈끔"; st.textContent = ".home-snow i { background: transparent !important; }"; document.head.append(st); });
    const 끔 = await 찍기();
    await p.evaluate(() => document.getElementById("눈끔").remove());
    if ((await 차이(켬[0], 끔[0])) > 0) 바탕다름++;
    for (let i = 1; i < 켬.length; i++) { if (!켬[i]) continue; 잰카드++; const n = await 차이(켬[i], 끔[i]); if (n > 0) { 다른카드++; 다른픽셀.push(n); } }
  }
  확인(바탕다름 === 3, `눈이 그려지고 있음 — 세 순간 모두 화면 전체 그림이 눈 켬 · 끔에 따라 다름(${바탕다름}/3)`);
  확인(다른카드 === 0, `눈은 카드 뒤 — 화면 안 카드 ${잰카드}장(세 순간 합) 중 눈 때문에 달라진 카드 ${다른카드}장${다른픽셀.length ? ` (다른 픽셀 ${다른픽셀.join(", ")})` : ""}`);
  await 비교.close(); await ctx.close();
}

for (const theme of ["dark", "light"]) {
  const { p, ctx } = await 열기("2026-12-17T12:00:00+09:00", { theme });
  const r = await 눈(p);
  // 밝은 테마에서는 흰 눈이 크림 바탕에 묻히므로 흰색이 아니어야 한다.
  확인(r.색 !== r.바탕 && (theme === "dark" || !r.색.startsWith("rgba(255, 255, 255")), `${theme} 눈 색 ${r.색} · 바탕 ${r.바탕}`);
  await ctx.close();
}

확인(errs.length === 0, `자바스크립트 오류 ${errs.length}건${errs.length ? " — " + errs[0] : ""}`);
console.log(ok ? "\n✅ 전부 통과" : "\n❌ 실패");
await b.close(); process.exit(ok ? 0 : 1);
