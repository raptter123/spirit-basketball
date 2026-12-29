import { getEventsOn, getUpcomingEvents, EVENT_TYPE_COLOR, SKIP_DAYS, EVENTS } from "./events.js";
import { getHolidayOn } from "./holidays.js";
import { dateStr } from "./util.js";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function toDateStr(y, m, d) {
  return dateStr(new Date(y, m, d));
}

function dotColor(type) {
  return EVENT_TYPE_COLOR[type] || "var(--accent)";
}

export function mountCalendar(container) {
  const today = new Date();
  let year = today.getFullYear();
  let month = today.getMonth();
  let selected = toDateStr(year, month, today.getDate());

  function render() {
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayStr = toDateStr(today.getFullYear(), today.getMonth(), today.getDate());

    let cells = "";
    for (let i = 0; i < firstWeekday; i++) {
      cells += `<div class="calendar-day empty"></div>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = toDateStr(year, month, d);
      const dayEvents = getEventsOn(dateStr);
      // 쉬는 날의 정기 일정은 색 점 대신 빈 고리로 — 일정은 있었지만 이번엔 쉰다.
      const types = [...new Set(dayEvents.filter((e) => !e.skipped).map((e) => e.type))];
      const offTypes = [...new Set(dayEvents.filter((e) => e.skipped).map((e) => e.type))];
      const holiday = getHolidayOn(dateStr);
      const classes = ["calendar-day"];
      if (dateStr === todayStr) classes.push("is-today");
      if (dateStr === selected) classes.push("is-selected");
      if (types.length || offTypes.length) classes.push("has-event");
      if (holiday) classes.push("is-holiday");
      const dots = types
        .map((t) => `<span class="event-dot" style="background:${dotColor(t)}"></span>`)
        .join("") + offTypes
        .map((t) => `<span class="event-dot is-off" style="border-color:${dotColor(t)}"></span>`)
        .join("");
      const 쉼말 = dayEvents.filter((e) => e.skipped).map((e) => `${e.title} 쉼${e.skipReason ? `(${e.skipReason})` : ""}`);
      const 풍선 = [holiday?.name, ...쉼말].filter(Boolean).join(" · ");
      cells += `<button type="button" class="${classes.join(" ")}" data-date="${dateStr}" ${
        풍선 ? `title="${풍선}"` : ""
      }>${d}${types.length || offTypes.length ? `<span class="event-dots">${dots}</span>` : ""}</button>`;
    }

    const selectedEvents = getEventsOn(selected);
    const selectedHoliday = getHolidayOn(selected);
    const upcoming = getUpcomingEvents(todayStr);

    container.innerHTML = `
      <div class="calendar">
        <div class="calendar-header">
          <button type="button" class="btn calendar-nav" data-nav="-1" aria-label="이전 달">‹</button>
          <span class="calendar-title">${year}년 ${month + 1}월</span>
          <button type="button" class="btn calendar-nav" data-nav="1" aria-label="다음 달">›</button>
        </div>
        <div class="calendar-grid calendar-weekdays">
          ${WEEKDAYS.map((w) => `<div class="calendar-weekday">${w}</div>`).join("")}
        </div>
        <div class="calendar-grid">${cells}</div>
        <div class="calendar-legend">
          <span><span class="legend-dot" style="background:${dotColor("자체전")}"></span>자체전</span>
          <span><span class="legend-dot" style="background:${dotColor("대회")}"></span>대회</span>
          ${EVENTS.some((e) => e.type === "모임") ? `<span><span class="legend-dot" style="background:${dotColor("모임")}"></span>모임</span>` : ""}
          <span class="legend-holiday">공휴일</span>
          ${SKIP_DAYS.length ? `<span><span class="legend-dot is-off"></span>쉼</span>` : ""}
        </div>
      </div>
      <div class="day-detail">
        <h2>${selected} 일정</h2>
        ${selectedHoliday ? `<p class="holiday-label">${selectedHoliday.name}</p>` : ""}
        ${
          selectedEvents.length
            ? selectedEvents.map((e) => eventCardHTML(e)).join("")
            : `<p class="hint">이 날에는 등록된 일정이 없어요.</p>`
        }
      </div>
      <div class="upcoming-list">
        <h2>다가오는 일정</h2>
        ${
          upcoming.length
            ? upcoming.map((e) => eventCardHTML(e)).join("")
            : `<p class="hint">예정된 일정이 없어요.</p>`
        }
      </div>
    `;

    container.querySelectorAll(".calendar-day[data-date]").forEach((el) => {
      el.addEventListener("click", () => {
        selected = el.dataset.date;
        render();
      });
    });
    container.querySelectorAll(".calendar-nav").forEach((el) => {
      el.addEventListener("click", () => {
        month += Number(el.dataset.nav);
        if (month < 0) {
          month = 11;
          year--;
        } else if (month > 11) {
          month = 0;
          year++;
        }
        render();
      });
    });
  }

  function eventCardHTML(e) {
    const badgeClass = e.type === "대회" ? "badge-defense" : e.type === "모임" ? "badge-set" : "badge-offense";
    if (e.skipped) {
      return `
      <div class="event-card is-off">
        <span class="badge ${badgeClass}">${e.type}</span>
        <strong>${e.title} — 쉬어요</strong>
        <div class="event-meta">${e.date}${e.skipReason ? ` · ${e.skipReason}` : ""}</div>
      </div>
    `;
    }
    return `
      <div class="event-card">
        <span class="badge ${badgeClass}">${e.type}</span>
        <strong>${e.title}</strong>
        <div class="event-meta">${e.date}${e.location ? ` · ${e.location}` : ""}</div>
        ${e.address ? `<div class="event-address">${e.address}</div>` : ""}
        <div class="event-details">
          ${e.note ? `<div><span class="event-detail-label">시간</span>${e.note}</div>` : ""}
          ${e.format ? `<div><span class="event-detail-label">방식</span>${e.format}</div>` : ""}
          ${e.fee ? `<div><span class="event-detail-label">참가비</span>${e.fee}</div>` : ""}
          ${e.gameTime ? `<div><span class="event-detail-label">경기</span>${e.gameTime}</div>` : ""}
          ${e.ball ? `<div><span class="event-detail-label">경기구</span>${e.ball}</div>` : ""}
        </div>
        ${
          e.rules && e.rules.length
            ? `<ol class="event-rules">${e.rules.map((r) => `<li>${r}</li>`).join("")}</ol>`
            : ""
        }
        ${
          e.notes && e.notes.length
            ? `<ul class="event-subnotes">${e.notes.map((n) => `<li>${n}</li>`).join("")}</ul>`
            : ""
        }
      </div>
    `;
  }

  render();
}
