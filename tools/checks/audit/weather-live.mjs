// 홈 날씨 줄을 진짜 날씨 서버(Open-Meteo)로 잰다.
//
// 회귀 시험(suites/weather.mjs)은 가짜 응답을 끼워 넣어서 "응답이 이런 모양이면 이렇게
// 보인다" 만 본다. 서버가 실제로 어떤 모양을 돌려주는지는 거기서 안 나온다 — 12/2 에 처음
// 진짜로 불러 보니 기상청 모델이 200 OK 에 값이 전부 null 이라 화면에 "0°C · 맑음" 이
// 떠 있었다(#187). 그래서 주간 점검 때 이 도구로 진짜 서버를 한 번 부른다.
//
// 재는 것
//   1) 다음 정기 경기(시작 · 끝 시각이 있는 일정) 날짜로 두 모델을 직접 물어
//      경기 시간대의 값이 몇 칸 차 있나 — 기상청(kma_seamless) · 기본
//   2) 그 경기 시작 47시간 전 시각으로 홈을 열어 사이트가 실제로 띄운 줄과 물은 순서
//   3) 띄운 기온이 어느 모델 값과 같은가
//
// 인터넷이 필요해서 PR 자동 검사(run.mjs)에는 넣지 않는다. 작업 환경에서 날씨 서버가
// 막혀 있으면(프록시 403) 그렇다고만 적고 끝난다.
//
// 종료 코드: 화면이 실제 값과 다를 때만 1 — 띄운 기온이 두 모델 어느 값과도 다르거나,
// 기본 모델에 값이 있는데 줄이 안 떴을 때. 매주 자동 점검(.github/workflows/weekly.yml)이
// 이걸로 알림을 낸다. 서버에 닿지 않거나 경기가 멀어 값이 없는 것은 0(버그가 아님).
import { chromium } from "playwright";
import { URL } from "../lib.mjs";

const 프록시 = process.env.HTTPS_PROXY || process.env.https_proxy;
const b = await chromium.launch(프록시 ? { proxy: { server: 프록시, bypass: "localhost,127.0.0.1" } } : {});
const 열기 = async (시각) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Asia/Seoul", ignoreHTTPSErrors: !!프록시 });
  await ctx.addInitScript(() => { window.__날씨시험 = true; });   // 자동 시험 브라우저에서도 묻게(weather.js)
  const p = await ctx.newPage();
  if (시각) await p.clock.install({ time: new Date(시각) });
  return { ctx, p };
};

// 다음 정기 경기
const 첫 = await 열기();
await 첫.p.goto(`${URL}/index.html#/`);
const e = await 첫.p.evaluate(async () => {
  const E = await import("./js/events.js"); const U = await import("./js/util.js");
  return E.getUpcomingEvents(U.todayStr(), 60).find((x) => x.startTime && x.endTime) || null;
});
if (!e) { console.log("시작 · 끝 시각이 있는 다가오는 일정이 60일 안에 없음 — 잴 것 없음"); await b.close(); process.exit(0); }
console.log(`다음 정기 경기: ${e.date} ${e.startTime}–${e.endTime} ${e.title}`);

// 1) 두 모델을 직접
const 직접 = await 첫.p.evaluate(async (e) => {
  const 묻기 = async (모델) => {
    const q = new URLSearchParams({ latitude: 37.5665, longitude: 127.0175, hourly: "temperature_2m,weather_code", timezone: "Asia/Seoul", start_date: e.date, end_date: e.date });
    if (모델) q.set("models", 모델);
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
      if (!r.ok) return { 상태: r.status };
      const h = (await r.json()).hourly;
      const a = Number(e.startTime.slice(0, 2)), z = Number(e.endTime.slice(0, 2));
      const 칸 = h.time.map((t, i) => [Number(t.slice(11, 13)), h.temperature_2m[i], h.weather_code[i]]).filter(([시]) => 시 >= a && 시 <= z);
      return { 상태: 200, 칸: 칸.length, 찬칸: 칸.filter(([, t]) => t != null).length, 시작: 칸[0]?.[1], 끝: 칸[칸.length - 1]?.[1], 코드: 칸.map(([, , c]) => c) };
    } catch (err) { return { 오류: String(err.message || err) }; }
  };
  return { 기상청: await 묻기("kma_seamless"), 기본: await 묻기(null) };
}, e);
await 첫.ctx.close();

const 줄 = (이름, r) => r.오류 ? `  ${이름}: 닿지 않음 — ${r.오류}` : r.상태 !== 200 ? `  ${이름}: HTTP ${r.상태}`
  : `  ${이름}: 경기 시간대 ${r.칸}칸 중 값 ${r.찬칸}칸 · 시작 ${r.시작 ?? "비어 있음"}°C · 끝 ${r.끝 ?? "비어 있음"}°C · 날씨 코드 ${r.코드.join(",")}`;
console.log("\n1) 날씨 서버 직접");
console.log(줄("기상청(kma_seamless)", 직접.기상청));
console.log(줄("기본 모델", 직접.기본));
if (직접.기본.오류 && 직접.기상청.오류) {
  console.log("\n⚠️ 날씨 서버에 닿지 않음 — 작업 환경 허용 목록에 api.open-meteo.com 이 있는지 본다. 여기서 끝.");
  await b.close(); process.exit(0);
}

// 2) 사이트가 실제로 띄운 줄 — 경기 시작 47시간 전(보이기 시작하고 1시간 뒤)
const 시작 = new Date(`${e.date}T${e.startTime}:00+09:00`).getTime();
const 연시각 = Math.max(Date.now(), 시작 - 47 * 3600e3);
const 둘 = await 열기(연시각);
const 물음 = [];
const 사이트상태 = [];
둘.p.on("request", (r) => { if (r.url().includes("open-meteo")) 물음.push(new globalThis.URL(r.url()).searchParams.get("models") || "기본"); });
둘.p.on("response", (r) => { if (r.url().includes("open-meteo")) 사이트상태.push(r.status()); });
await 둘.p.goto(`${URL}/index.html#/`); await 둘.p.waitForTimeout(8000);
const 화면 = await 둘.p.evaluate(() => {
  const el = document.getElementById("home-weather");
  return el ? (el.hidden ? "(자리는 있으나 숨김 — 못 받음)" : el.textContent.replace(/\s+/g, " ").trim()) : "(자리 없음)";
});
await 둘.ctx.close();
const 연글 = new Date(연시각).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
console.log(`\n2) 사이트 화면 (${연글} 으로 열기)`);
console.log(`  물은 순서: ${물음.join(" → ") || "없음"}${사이트상태.length ? ` (HTTP ${사이트상태.join(" · ")})` : ""}`);
console.log(`  띄운 줄: ${화면}`);

// 3) 띄운 기온이 어느 모델 것인가
const 기온들 = [...화면.matchAll(/(−?-?\d+)°C/g)].map((m) => Number(m[1].replace("−", "-")));
const 같나 = (r) => r.찬칸 && 기온들.length === 2 && Math.round(r.시작) === 기온들[0] && Math.round(r.끝) === 기온들[1];
const 출처 = 같나(직접.기상청) ? "기상청" : 같나(직접.기본) ? "기본 모델" : null;
console.log("\n3) 맞대 보기");
let 틀림 = false;
if (!기온들.length && 사이트상태.some((x) => x !== 200)) console.log(`  ⏸️ 사이트가 물을 때 날씨 서버가 값을 안 줘서(HTTP ${사이트상태.join(" · ")}) 줄이 숨음 — 사이트 잘못 아님`);
else if (직접.기본.상태 !== 200 && 직접.기상청.상태 !== 200) console.log(`  ⏸️ 날씨 서버가 값을 안 줘서 맞대 보지 못함(HTTP ${직접.기본.상태 ?? "-"} · ${직접.기상청.상태 ?? "-"}, 429 는 요청이 너무 많다는 뜻)`);
else if (출처) console.log(`  ✅ 띄운 기온 ${기온들.join(" · ")}°C = ${출처} 값`);
else if (!기온들.length) { 틀림 = !!직접.기본.찬칸; console.log(`  ⚠️ 줄이 안 떴음 — 기본 모델에 값이 ${직접.기본.찬칸 ? "있는데" : "없어서"}`); }
else { 틀림 = true; console.log(`  ⚠️ 띄운 기온 ${기온들.join(" · ")}°C 가 두 모델 어느 값과도 다름`); }
if (직접.기상청.찬칸 === 0) console.log("  ℹ️ 기상청 모델은 지금 값이 비어 있음 — 기본 모델로 돌아가는 중");

await b.close(); process.exit(틀림 ? 1 : 0);
