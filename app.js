/**
 * Nepali Calendar Application (Bikram Sambat)
 * app.js — Core logic: data loading, rendering, navigation
 *
 * Date accuracy:
 *  - Month day-counts from ashesh.com.np (authoritative BS source),
 *    cross-verified by nepaliCalendarJava, milantarami/nepali-calendar,
 *    kbwood/calendars, International-Nepal-Fellowship.
 *  - Each month's `startAD` is the exact AD date of BS day 1 of that month,
 *    derived from verified anchors:
 *      BS 2081 Baisakh 1 = April 13 2024 (Saturday)
 *      BS 2082 Baisakh 1 = April 14 2025 (Monday)
 *      BS 2083 Baisakh 1 = April 14 2026 (Tuesday)
 *  - Today's BS date uses table lookup — no formula approximation.
 */

const NEPALI_DIGITS = ['०','१','२','३','४','५','६','७','८','९'];
const WEEKDAYS      = ['आइत','सोम','मंगल','बुध','बिहि','शुक्र','शनि'];
const WEEKDAYS_FULL = ['आइतबार','सोमबार','मंगलबार','बुधबार','बिहिबार','शुक्रबार','शनिबार'];
const MONTHS        = ['बैशाख','जेठ','असार','साउन','भदौ','आश्विन','कार्तिक','मंसिर','पुष','माघ','फागुन','चैत'];

let calendarData = {};
let currentBS    = { year: 2082, month: 1 };
let todayBS      = { year: 2082, month: 1, day: 1 };
let selectedDay  = null;

// ── Utilities ─────────────────────────────────────────────────────────────────

function toNepaliDigits(num) {
  return String(num).split('').map(ch => {
    const d = parseInt(ch);
    return isNaN(d) ? ch : NEPALI_DIGITS[d];
  }).join('');
}

/**
 * Determine today's BS date by scanning the verified startAD lookup table.
 * Each month entry has a `startAD` (the AD date of BS day 1 of that month).
 * We find which month window today falls in, then compute the day offset.
 */
function getTodayBS() {
  const today    = new Date();
  const todayStr = today.getFullYear() + '-' +
    String(today.getMonth() + 1).padStart(2, '0') + '-' +
    String(today.getDate()).padStart(2, '0');

  const entries = [];
  for (const [yr, months] of Object.entries(calendarData)) {
    for (const [mo, data] of Object.entries(months)) {
      if (data.startAD) {
        entries.push({ bsYear: parseInt(yr), bsMonth: parseInt(mo), days: data.days, startAD: data.startAD });
      }
    }
  }
  entries.sort((a, b) => a.startAD.localeCompare(b.startAD));

  for (let i = 0; i < entries.length; i++) {
    const e         = entries[i];
    const nextStart = i + 1 < entries.length ? entries[i + 1].startAD : '9999-12-31';
    if (todayStr >= e.startAD && todayStr < nextStart) {
      const msPerDay  = 86400000;
      const startDate = new Date(e.startAD + 'T00:00:00');
      const todayDate = new Date(todayStr  + 'T00:00:00');
      const diffDays  = Math.round((todayDate - startDate) / msPerDay);
      return { year: e.bsYear, month: e.bsMonth, day: diffDays + 1 };
    }
  }

  const first = entries[0];
  return { year: first.bsYear, month: first.bsMonth, day: 1 };
}

/** Compute the AD date label for a given BS day in a month */
function getADDateLabel(bsDay, monthData) {
  if (!monthData.startAD) return '';
  const d = new Date(monthData.startAD + 'T00:00:00');
  d.setDate(d.getDate() + bsDay - 1);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

// ── Data Loading ──────────────────────────────────────────────────────────────

async function loadCalendarData() {
  try {
    const res = await fetch('calendar.json');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    calendarData = await res.json();
    init();
  } catch (err) {
    console.error(err);
    document.getElementById('loader').innerHTML =
      '<p style="color:#e85a5a">पात्रो डेटा लोड गर्न सकिएन।<br>पृष्ठ पुनः लोड गर्नुहोस्।</p>';
  }
}

// ── Render ────────────────────────────────────────────────────────────────────

function renderHeader() {
  const md = calendarData[currentBS.year]?.[currentBS.month];
  document.getElementById('current-month').textContent = md?.month ?? MONTHS[currentBS.month - 1];
  document.getElementById('current-year').textContent  = toNepaliDigits(currentBS.year);

  const prevY = currentBS.month === 1  ? currentBS.year - 1 : currentBS.year;
  const prevM = currentBS.month === 1  ? 12 : currentBS.month - 1;
  const nextY = currentBS.month === 12 ? currentBS.year + 1 : currentBS.year;
  const nextM = currentBS.month === 12 ? 1  : currentBS.month + 1;

  document.getElementById('btn-prev').disabled = !calendarData[prevY]?.[prevM];
  document.getElementById('btn-next').disabled = !calendarData[nextY]?.[nextM];
}

function renderWeekdays() {
  const container = document.getElementById('weekday-row');
  container.innerHTML = '';
  WEEKDAYS.forEach((day, i) => {
    const el = document.createElement('div');
    el.className = 'weekday-cell' + (i === 0 ? ' sunday' : '');
    el.textContent = day;
    container.appendChild(el);
  });
}

function renderGrid() {
  const monthData = calendarData[currentBS.year]?.[currentBS.month];
  const grid      = document.getElementById('calendar-grid');
  grid.innerHTML  = '';

  if (!monthData) {
    grid.innerHTML = '<div style="grid-column:span 7;text-align:center;padding:2rem;color:#8b8499">डेटा उपलब्ध छैन।</div>';
    return;
  }

  const { days, startDay, events } = monthData;
  const isCurrentMonth = currentBS.year === todayBS.year && currentBS.month === todayBS.month;

  // Empty cells before day 1
  for (let i = 0; i < startDay; i++) {
    const empty = document.createElement('div');
    empty.className = 'day-cell empty';
    grid.appendChild(empty);
  }

  // Day cells
  for (let day = 1; day <= days; day++) {
    const isToday    = isCurrentMonth && day === todayBS.day;
    const isSunday   = (startDay + day - 1) % 7 === 0;
    const eventText  = events?.[String(day)] ?? '';
    const isSelected = selectedDay === day;

    const cell = document.createElement('div');
    cell.className = [
      'day-cell',
      isToday                  ? 'today'      : '',
      isSunday                 ? 'sunday-day' : '',
      eventText                ? 'has-event'  : '',
      isSelected && !isToday   ? 'selected'   : '',
    ].filter(Boolean).join(' ');

    cell.dataset.day     = day;
    cell.dataset.tooltip = eventText;

    const numEl = document.createElement('span');
    numEl.className = 'day-number';
    numEl.textContent = toNepaliDigits(day);
    cell.appendChild(numEl);

    if (eventText) {
      const badge = document.createElement('span');
      badge.className   = 'event-badge';
      badge.textContent = eventText;
      cell.appendChild(badge);
    }

    if (isToday) {
      const dot = document.createElement('span');
      dot.className = 'today-dot';
      cell.appendChild(dot);
    }

    cell.addEventListener('click', () => handleDayClick(day, eventText, cell));
    grid.appendChild(cell);
  }

  renderEventPanel(monthData);
}

function renderEventPanel(monthData) {
  const panel   = document.getElementById('event-list');
  const events  = monthData?.events ?? {};
  const entries = Object.entries(events).sort((a, b) => parseInt(a[0]) - parseInt(b[0]));

  panel.innerHTML = entries.length === 0
    ? '<p class="no-events">यस महिनामा कुनै उत्सव छैन।</p>'
    : entries.map(([day, name]) =>
        `<div class="event-item">
           <span class="event-day">${toNepaliDigits(day)}</span>
           <span class="event-name">${name}</span>
         </div>`
      ).join('');
}

function renderSelectedInfo(day, eventText) {
  const infoEl    = document.getElementById('selected-info');
  const monthData = calendarData[currentBS.year]?.[currentBS.month];
  const monthName = monthData?.month ?? MONTHS[currentBS.month - 1];
  const weekdayIdx = (monthData.startDay + day - 1) % 7;
  const adLabel    = getADDateLabel(day, monthData);

  infoEl.innerHTML = `
    <div class="selected-date">
      <span class="sel-day">${toNepaliDigits(day)}</span>
      <span class="sel-detail">
        <span class="sel-weekday">${WEEKDAYS_FULL[weekdayIdx]}</span>
        <span class="sel-month">${monthName} ${toNepaliDigits(currentBS.year)}</span>
        ${adLabel ? `<span class="sel-ad">${adLabel}</span>` : ''}
      </span>
    </div>
    ${eventText ? `<div class="sel-event">🎉 ${eventText}</div>` : ''}
  `;
  infoEl.classList.add('visible');
}

// ── Interaction ───────────────────────────────────────────────────────────────

function handleDayClick(day, eventText, cell) {
  document.querySelectorAll('.day-cell.selected').forEach(el => el.classList.remove('selected'));

  if (selectedDay === day) {
    selectedDay = null;
    document.getElementById('selected-info').classList.remove('visible');
    return;
  }
  selectedDay = day;
  if (!cell.classList.contains('today')) cell.classList.add('selected');
  renderSelectedInfo(day, eventText);
}

function navigate(direction) {
  selectedDay = null;
  document.getElementById('selected-info').classList.remove('visible');

  currentBS.month += direction;
  if (currentBS.month > 12) { currentBS.month = 1;  currentBS.year++; }
  if (currentBS.month < 1)  { currentBS.month = 12; currentBS.year--; }

  renderHeader();
  renderGrid();
  animateCalendar(direction);
  syncSelects();
}

function goToToday() {
  selectedDay = null;
  document.getElementById('selected-info').classList.remove('visible');
  currentBS = { year: todayBS.year, month: todayBS.month };
  renderHeader();
  renderGrid();
  animateCalendar(0);
  syncSelects();
  setTimeout(() => {
    const tc = document.querySelector('.day-cell.today');
    if (tc) { tc.classList.add('pulse'); setTimeout(() => tc.classList.remove('pulse'), 900); }
  }, 80);
}

function animateCalendar(direction) {
  const grid = document.getElementById('calendar-grid');
  const cls  = direction > 0 ? 'slide-left' : direction < 0 ? 'slide-right' : 'fade-in';
  grid.classList.remove('slide-left', 'slide-right', 'fade-in');
  void grid.offsetWidth;
  grid.classList.add(cls);
}

// ── Quick Jump ────────────────────────────────────────────────────────────────

function populateSelects() {
  const yearSel  = document.getElementById('year-select');
  const monthSel = document.getElementById('month-select');
  yearSel.innerHTML = '';
  Object.keys(calendarData).sort().forEach(yr => {
    
    const opt = document.createElement('option');
    opt.value = yr;
    opt.textContent = toNepaliDigits(yr);
    if (parseInt(yr) === currentBS.year) opt.selected = true;
    yearSel.appendChild(opt);
  });
  monthSel.innerHTML = '';
  MONTHS.forEach((name, i) => {
    const opt = document.createElement('option');
    opt.value = i + 1;
    opt.textContent = name;
    if (i + 1 === currentBS.month) opt.selected = true;
    monthSel.appendChild(opt);
  });
}

function syncSelects() {
  document.getElementById('year-select').value  = currentBS.year;
  document.getElementById('month-select').value = currentBS.month;
}

function jumpToSelection() {
  const yr = parseInt(document.getElementById('year-select').value);
  const mo = parseInt(document.getElementById('month-select').value);
  if (!calendarData[yr]?.[mo]) return;
  selectedDay = null;
  document.getElementById('selected-info').classList.remove('visible');
  currentBS = { year: yr, month: mo };
  renderHeader();
  renderGrid();
  animateCalendar(0);
}

// ── Init ──────────────────────────────────────────────────────────────────────

function init() {
  todayBS   = getTodayBS();
  currentBS = calendarData[todayBS.year]?.[todayBS.month]
    ? { year: todayBS.year, month: todayBS.month }
    : { year: parseInt(Object.keys(calendarData).sort()[0]), month: 1 };

  renderWeekdays();
  populateSelects();
  renderHeader();
  renderGrid();
  animateCalendar(0);

  document.getElementById('btn-prev').addEventListener('click', () => navigate(-1));
  document.getElementById('btn-next').addEventListener('click', () => navigate(1));
  document.getElementById('btn-today').addEventListener('click', goToToday);
  document.getElementById('year-select').addEventListener('change', jumpToSelection);
  document.getElementById('month-select').addEventListener('change', jumpToSelection);

  document.getElementById('loader').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
}

window.addEventListener('DOMContentLoaded', loadCalendarData);
