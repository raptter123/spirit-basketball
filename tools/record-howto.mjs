// 기록 탭 사용법 그림 한 장 만들기 (12/29 기록 탭 개선 C2).
//
// 밴드에 올려 둘 한 장짜리 그림이다. 손으로 그리면 화면이 바뀔 때마다 그림이 거짓말을
// 하게 되므로, **진짜 기록 화면을 Playwright 로 눌러 가며 찍고** 그 조각들을 한 장에
// 모은다. 화면이 바뀌면 이 스크립트를 다시 돌리면 된다.
//
// 쓰는 법 (저장소 안에서):
//   npx --offline http-server -p 8911 -s .
//   /opt/node22/bin/node tools/record-howto.mjs            → docs/record-howto.png
//   /opt/node22/bin/node tools/record-howto.mjs 나갈.png   → 원하는 곳
//
// 그림은 가로 1080px(밴드 · 카톡에서 폰 너비로 줄어 보이는 크기). 화면 조각은 390px
// 폰 화면을 2배로 찍은 것이라 줄어도 글씨가 뭉개지지 않는다.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { chromium } from "playwright";

const URL = process.env.CHECK_URL || "http://127.0.0.1:8911";
const 저장소 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const 나갈곳 = path.resolve(process.argv[2] || path.join(저장소, "docs", "record-howto.png"));

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const 오류 = [];
p.on("pageerror", (e) => 오류.push(e.message));

// 팀 편성에서 넘어온 것처럼 5 대 5 + 벤치 한 명씩. 밝은 테마(밴드 흰 바탕에 어울린다).
await p.goto(`${URL}/index.html#/`); await p.waitForTimeout(300);
await p.evaluate(async () => {
  localStorage.setItem("spirit-theme", "light");
  localStorage.removeItem("spirit-record-session");
  const { ROSTER } = await import("./js/roster.js");
  const sel = ROSTER.slice(0, 12).map((x) => x.name);
  const asg = {}; sel.forEach((n, i) => (asg[n] = i % 2));
  localStorage.setItem("spirit-team-builder-draft", JSON.stringify({ teamCount: 2, gameDate: "2026-10-18", selected: sel, assignments: asg }));
});
await p.goto(`${URL}/index.html?howto=${Date.now()}#/record`); await p.waitForTimeout(600);
await p.click("#rec-use-draft"); await p.waitForTimeout(500);

const 쉬기 = (ms = 150) => p.waitForTimeout(ms);
const 코트 = async (fx, fy) => {
  const r = await p.evaluate(([fx, fy]) => {
    const b = document.getElementById("rec-court-svg").getBoundingClientRect();
    return [b.left + b.width * fx, b.top + b.height * fy];
  }, [fx, fy]);
  await p.mouse.click(...r); await 쉬기();
};
const 칩 = (n) => `.rec-pchip >> nth=${n}`;

/** 화면 위에 표시를 얹고 찍는다. 표시는 찍은 뒤 지운다(화면 상태는 그대로).
 *  marks: [{ sel, n, at }] — n 이 있으면 번호 동그라미, 없으면 누를 곳에 빨간 테두리.
 *  at 은 동그라미를 요소 안 어디에 둘지("tr" 오른쪽 위 · "c" 가운데 · "l" 왼쪽). */
async function 찍기(clipSels, marks = [], pad = 5) {
  await p.evaluate((marks) => {
    for (const m of marks) {
      const el = document.querySelector(m.sel);
      if (!el) throw new Error(`표시할 곳이 없음: ${m.sel}`);
      if (m.n == null) {
        el.dataset.howtoRing = el.style.outline;
        Object.assign(el.style, { outline: "3px solid #d80204", outlineOffset: "1px" });
        continue;
      }
      const r = el.getBoundingClientRect();
      const d = document.createElement("div");
      d.className = "howto-mark";
      d.textContent = m.n;
      const [x, y] = m.at === "c" ? [r.left + r.width / 2, r.top + r.height / 2]
        : m.at === "l" ? [r.left + 2, r.top + r.height / 2]
        : [r.right - 6, r.top - 4];
      Object.assign(d.style, {
        position: "fixed", left: `${x - 15}px`, top: `${y - 15}px`, width: "30px", height: "30px",
        borderRadius: "50%", background: "#d80204", color: "#fff", font: "800 18px/30px sans-serif",
        textAlign: "center", boxShadow: "0 0 0 3px #fff, 0 2px 6px rgba(0,0,0,.35)", zIndex: 99, pointerEvents: "none",
      });
      document.body.appendChild(d);
    }
  }, marks);
  const 상자 = await p.evaluate((sels) => {
    // 찍을 곳이 화면 밖이면 clip 이 비므로 먼저 화면 안으로 굴린다.
    document.querySelector(sels[0])?.scrollIntoView({ block: "center" });
    const rs = sels.map((s) => {
      const el = document.querySelector(s);
      if (!el) throw new Error(`찍을 곳이 없음: ${s}`);
      return el.getBoundingClientRect();
    });
    const x0 = Math.min(...rs.map((r) => r.left)), y0 = Math.min(...rs.map((r) => r.top));
    const x1 = Math.max(...rs.map((r) => r.right)), y1 = Math.max(...rs.map((r) => r.bottom));
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  }, clipSels);
  // 테두리 · 동그라미가 가장자리에서 잘리지 않게 둘레를 조금 넓힌다.
  const clip = { x: Math.max(0, 상자.x - pad), y: Math.max(0, 상자.y - pad), width: Math.min(390, 상자.width + pad * 2), height: 상자.height + pad * 2 };
  const buf = await p.screenshot({ clip });
  await p.evaluate(() => {
    document.querySelectorAll(".howto-mark").forEach((d) => d.remove());
    document.querySelectorAll("[data-howto-ring]").forEach((el) => {
      el.style.outline = el.dataset.howtoRing; el.style.outlineOffset = ""; delete el.dataset.howtoRing;
    });
  });
  return `data:image/png;base64,${buf.toString("base64")}`;
}

const 그림 = {};

// 1) 슛 — 자리 → 사람 → 결과
await 코트(0.3, 0.55);
await p.click(칩(0)); await 쉬기();
그림.슛 = await 찍기([".rec-court", ".rec-side .rec-team-row", ".rec-act"], [
  { sel: ".rec-shot-live", n: "1", at: "c" },
  { sel: ".rec-pchip.is-armed", n: "2" },
  { sel: "#rec-made", n: "3", at: "l" },
]);

// 2) 성공 뒤 — "어시?" 붙은 같은 팀을 누르면 어시
await p.click("#rec-made"); await 쉬기(120);
그림.어시 = await 찍기([".rec-team-row"]);
const 어시칩수 = await p.locator(".rec-pchip.is-ast-ask").count();
await p.waitForTimeout(3200);   // 3초 지나 "어시?" 가 사라지게 둔다

// 3) 실패 뒤 — 공격 / 수비 리바 단추가 바로 뜬다
await 코트(0.65, 0.4);
await p.click(칩(7)); await 쉬기();
await p.click("#rec-miss"); await 쉬기(120);
그림.리바 = await 찍기([".rec-act"]);
await p.click("#rec-reb-d"); await 쉬기();
await p.click(칩(1)); await 쉬기();

// 4) 그 밖 — 단추 먼저, 그다음 사람
await p.click('[data-spot="stl"]'); await 쉬기();
그림.그밖 = await 찍기([".rec-events"], [{ sel: '[data-spot="stl"]' }]);
await p.click(칩(6)); await 쉬기(2100);

// 5) 되돌리기
그림.되돌리기 = await 찍기([".rec-log"], [{ sel: "#rec-undo" }]);

// 6) 교체 — 벤치 열고 넣을 사람 → 나갈 사람
await p.click(".rec-bench summary"); await 쉬기();
그림.교체 = await 찍기([".rec-bench"], [{ sel: ".rec-sub" }]);

// 7) 쿼터 — 위쪽 쿼터 단추
그림.쿼터 = await 찍기([".rec-top"], [{ sel: "#rec-q" }]);

// 8) 끝 — 결과 보기
그림.끝 = await 찍기([".rec-bottom"], [{ sel: "#rec-finish" }]);

if (어시칩수 !== 4) throw new Error(`"어시?" 칩이 4명이 아님: ${어시칩수}`);
if (오류.length) throw new Error(`화면 오류: ${오류.join(" / ")}`);

// ── 한 장으로 모으기 ──
const 칸 = (번호, 제목, 말, img, 넓이 = 440) => `
  <section class="row">
    <div class="txt">
      <div class="no">${번호}</div>
      <h2>${제목}</h2>
      ${말}
    </div>
    <img src="${img}" style="width:${넓이}px" />
  </section>`;

const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 1080px; background: #fff3dd; color: #2a1458;
    font-family: "Pretendard", "Apple SD Gothic Neo", "Noto Sans CJK KR", "Malgun Gothic", sans-serif; padding: 56px 48px 44px; word-break: keep-all; }
  header { margin-bottom: 36px; }
  header h1 { font-size: 64px; font-weight: 900; letter-spacing: -1px; }
  header p { font-size: 32px; color: #6b5d86; margin-top: 10px; }
  .big { background: #fff; border-radius: 28px; padding: 32px; display: flex; gap: 32px; align-items: center; margin-bottom: 24px;
    box-shadow: 0 2px 0 rgba(42,20,88,.08); }
  .big img { width: 470px; border-radius: 16px; }
  .big .steps { flex: 1; }
  .big h2 { font-size: 44px; font-weight: 900; margin-bottom: 20px; }
  .step { display: flex; align-items: center; gap: 16px; font-size: 34px; font-weight: 700; margin: 16px 0; line-height: 1.25; }
  .dot { flex: none; width: 52px; height: 52px; border-radius: 50%; background: #d80204; color: #fff; font-size: 30px; font-weight: 900;
    display: grid; place-items: center; }
  .step small { display: block; font-size: 26px; font-weight: 500; color: #6b5d86; }
  .arrow { font-size: 28px; color: #6b5d86; padding-left: 14px; }
  .row { background: #fff; border-radius: 28px; padding: 28px 32px; display: flex; gap: 28px; align-items: center; margin-bottom: 20px;
    box-shadow: 0 2px 0 rgba(42,20,88,.08); }
  .row img { border-radius: 14px; flex: none; }
  .row .txt { flex: 1; }
  .row .no { font-size: 24px; font-weight: 800; color: #b00203; margin-bottom: 6px; }
  .row h2 { font-size: 38px; font-weight: 900; margin-bottom: 10px; line-height: 1.2; }
  .row p { font-size: 28px; line-height: 1.4; color: #3d2a6e; }
  .row b { color: #b00203; }
  .two { display: flex; gap: 20px; }
  .two .row { flex: 1; flex-direction: column; align-items: stretch; }
  .two .row img { width: 100% !important; }
  footer { margin-top: 28px; font-size: 26px; color: #6b5d86; text-align: center; line-height: 1.5; }
</style></head><body>
  <header>
    <h1>🏀 기록 탭 사용법</h1>
    <p>이 순서만 손에 익히면 돼요. 틀려도 ↩ 하나로 지워져요.</p>
  </header>

  <section class="big">
    <img src="${그림.슛}" />
    <div class="steps">
      <h2>슛은 세 번</h2>
      <div class="step"><span class="dot">1</span><span>쏜 <b>자리</b>를 코트에서 콕<small>2점 · 3점은 자리로 저절로</small></span></div>
      <div class="arrow">↓</div>
      <div class="step"><span class="dot">2</span><span>쏜 <b>사람</b></span></div>
      <div class="arrow">↓</div>
      <div class="step"><span class="dot">3</span><span><b>✓ 성공</b> 또는 <b>✗ 실패</b></span></div>
    </div>
  </section>

  <div class="two">
    ${칸("성공했으면", "3초 안에 어시", `<p><b>어시?</b> 가 붙은 같은 팀을 콕. 어시가 없으면 그냥 다음 거 누르면 돼요.</p>`, 그림.어시)}
    ${칸("실패했으면", "리바 단추가 바로 떠요", `<p><b>공격 · 수비</b> 고르고 → 잡은 사람. 리바를 못 봤으면 그냥 코트를 누르면 접혀요.</p>`, 그림.리바)}
  </div>

  ${칸("그 밖의 것", "단추 먼저, 그다음 사람", `<p>스틸 · 블락 · 턴오버 · 파울 · 자유투 · 어시.<br />사람을 먼저 눌러도 돼요.</p>`, 그림.그밖)}
  ${칸("잘못 눌렀으면", "↩ 되돌리기", `<p>방금 것 하나가 지워져요. 무엇을 지웠는지 위에 떠요.</p>`, 그림.되돌리기)}
  ${칸("교체", "넣을 사람 → 나갈 사람", `<p>벤치를 열어 <b>○○ 넣기</b> → 코트 위에서 나갈 사람을 콕.</p>`, 그림.교체)}

  <div class="two">
    ${칸("쿼터가 끝나면", "위쪽 쿼터 단추", `<p>점수판이랑 같은지 물어봐요. 다르면 빠진 슛을 그때 채워요.</p>`, 그림.쿼터)}
    ${칸("경기가 끝나면", "결과 보기", `<p>결과 이미지 · 엑셀을 거기서 받아요.</p>`, 그림.끝)}
  </div>

  <footer>홈페이지 → 기록 탭 · 팀 편성에서 넘어오면 명단이 저절로 채워져요</footer>
</body></html>`;

const 모음 = await b.newPage({ viewport: { width: 1080, height: 800 }, deviceScaleFactor: 1 });
await 모음.setContent(html);
await 모음.waitForTimeout(300);
fs.mkdirSync(path.dirname(나갈곳), { recursive: true });
await 모음.screenshot({ path: 나갈곳, fullPage: true });
const 크기 = await 모음.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
console.log(`그림 ${크기[0]}×${크기[1]} → ${path.relative(process.cwd(), 나갈곳)}`);
await b.close();
