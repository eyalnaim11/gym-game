// ===== מסך הסטטיסטיקות (Tab): שיאים, מדליות והישגים =====
import { state, muscleLevel } from './state.js';
import { MUSCLES, MUSCLE_NAMES, STATIONS, NEW_STATIONS, ACHIEVEMENTS,
         HOUSES, MISSIONS } from './config.js';
import { MEDALS, recordFor } from './medals.js';
import { openModal, ltr } from './ui.js';

const num = n => Math.round(n || 0).toLocaleString('he-IL');

// כל התחנות שהשחקן יכול להתאמן בהן — הרגילות תמיד, של האחוזה רק כשיש אחוזה
function stationList() {
  const base = Object.keys(STATIONS).map(k => ({ key: k, meta: STATIONS[k] }));
  const estate = Object.keys(NEW_STATIONS).map(k => ({ key: k, meta: NEW_STATIONS[k] }));
  return state.houseTier >= 4 ? base.concat(estate) : base;
}

export function openStats() {
  const s = state.stats;
  const stations = stationList();

  let html = `<h2>📊 הכרטיס שלי</h2>
    <div class="sub">כל מה שהשגת עד עכשיו. שיא אישי נשבר רק כשמשחקים טוב יותר.</div>`;

  // ---------- שורת מספרים גדולים ----------
  html += `<div class="stat-grid">
    ${tile('חזרות סה"כ', num(s.reps))}
    ${tile('סטים', num(s.sets))}
    ${tile('חזרות מושלמות', num(s.perfects))}
    ${tile('קומבו שיא', num(s.bestCombo))}
    ${tile('הרווחת סה"כ', num(s.moneyEarned) + '₪')}
    ${tile('הבית', HOUSES[state.houseTier].name)}
  </div>`;

  // ---------- מדליות ----------
  const counts = state.medalCounts || [];
  html += `<h3 class="sec">המדליות שלי</h3><div class="medal-row">`;
  for (let i = 1; i < MEDALS.length; i++) {
    html += `<div class="medal-chip"><span class="mi">${MEDALS[i].icon}</span>
      <span class="mn">${MEDALS[i].name}</span><span class="mc">${num(counts[i])}</span></div>`;
  }
  html += `</div>`;

  // ---------- שיאים לפי תחנה ----------
  html += `<h3 class="sec">שיאים אישיים</h3><div class="rec-list">`;
  for (const { key, meta } of stations) {
    const rec = recordFor(state, key);
    const med = MEDALS[rec.bestMedal] || MEDALS[0];
    const empty = rec.sets === 0;
    html += `<div class="rec-row${empty ? ' empty' : ''}">
      <span class="r-ico">${meta.icon}</span>
      <span class="r-name">${meta.name}</span>
      <span class="r-sets">${empty ? 'עוד לא התאמנת כאן' : num(rec.sets) + ' סטים'}</span>
      <span class="r-medal">${empty ? '' : med.icon}</span>
      <span class="r-score">${empty ? '—' : rec.bestScore}</span>
    </div>`;
  }
  html += `</div>`;

  // ---------- שרירים ----------
  html += `<h3 class="sec">רמות שרירים</h3><div class="stat-grid">`;
  for (const m of MUSCLES) html += tile(MUSCLE_NAMES[m], 'רמה ' + muscleLevel(m));
  html += `</div>`;

  // ---------- הישגים ----------
  const done = state.achievementsDone || [];
  html += `<h3 class="sec">הישגים ${ltr(`(${done.length}/${ACHIEVEMENTS.length})`)}</h3><div class="ach-list">`;
  for (const a of ACHIEVEMENTS) {
    const got = done.includes(a.id);
    html += `<div class="ach-row${got ? ' got' : ''}">
      <span class="a-ico">${got ? '🏆' : '🔒'}</span>
      <span class="a-text">${a.text}</span>
      <span class="a-rew">${num(a.reward)}₪</span>
    </div>`;
  }
  html += `</div>`;

  // ---------- התקדמות במשימות ----------
  const mi = Math.min(state.missionIndex, MISSIONS.length);
  html += `<h3 class="sec">משימות</h3>
    <div class="prog-wrap"><div class="prog-bar"><div style="width:${mi / MISSIONS.length * 100}%"></div></div>
    <div class="prog-txt">${ltr(String(mi))} מתוך ${ltr(String(MISSIONS.length))} הושלמו</div></div>`;

  openModal(html);
}

function tile(label, value) {
  return `<div class="stat-tile"><div class="sv">${value}</div><div class="sl">${label}</div></div>`;
}

