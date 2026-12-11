// ===== אתגרי היום + רצף ימים =====
// "יום" במשחק = מחזור יום-לילה מלא (10 דקות). בכל יום חדש מוגרלים 3 אתגרים
// חדשים; השלמת שלושתם נותנת בונוס. במקביל נשמר רצף ימים *אמיתיים* — כל יום
// קלנדרי שחוזרים לשחק בו מגדיל מכפיל כסף קבוע.
import { state, save } from './state.js';
import { toast } from './ui.js';
import { sfx } from './audio.js';
import { totalMedals } from './medals.js';

const MAX_STREAK_BONUS = 10;      // מעבר ל-10 ימים הבונוס מפסיק לגדול
const STREAK_STEP = 0.03;         // 3% לכל יום ברצף

// ---------- הגדרות האתגרים ----------
// metric(state) מחזיר מספר מצטבר; ההתקדמות נמדדת מול הבסיס שנשמר בתחילת היום.
const TYPES = {
  reps:     { text: n => `עשה ${n} חזרות`,               metric: s => s.stats.reps,        range: [45, 90],  reward: [400, 900] },
  perfects: { text: n => `פגע ב-${n} חזרות מושלמות`,     metric: s => s.stats.perfects,    range: [12, 26],  reward: [500, 1200] },
  sets:     { text: n => `השלם ${n} סטים`,               metric: s => s.stats.sets,        range: [4, 8],    reward: [450, 1000] },
  medals:   { text: n => `הרווח ${n} מדליות`,            metric: s => totalMedals(s, 1),   range: [3, 6],    reward: [600, 1400] },
  gold:     { text: n => `הרווח ${n} מדליות זהב ומעלה`,  metric: s => totalMedals(s, 3),   range: [1, 3],    reward: [900, 2200] },
  money:    { text: n => `הרווח ${n.toLocaleString('he-IL')}₪`, metric: s => s.stats.moneyEarned, range: [600, 2500], reward: [400, 1100] },
  stations: { text: n => `התאמן ב-${n} מכשירים שונים`,   metric: s => (s.daily && s.daily.stationsUsed ? s.daily.stationsUsed.length : 0),
              range: [3, 4], reward: [700, 1500], noBaseline: true },
};

const TYPE_KEYS = Object.keys(TYPES);

function rand(a, b) { return a + Math.random() * (b - a); }
function scaleFor() {
  // ככל שהבית והרמות מתקדמים — האתגרים גדלים יחד איתך
  return 0.55 + state.houseTier * 0.14;
}

function makeChallenge(typeKey) {
  const t = TYPES[typeKey];
  const k = scaleFor();
  const goal = Math.max(1, Math.round(rand(t.range[0], t.range[1]) * (typeKey === 'stations' ? 1 : k)));
  const reward = Math.round(rand(t.reward[0], t.reward[1]) * (0.7 + state.houseTier * 0.35));
  return {
    type: typeKey, goal, reward, done: false,
    base: t.noBaseline ? 0 : t.metric(state),
  };
}

export function dailyState() {
  if (!state.daily) {
    state.daily = { dayIndex: 0, challenges: [], stationsUsed: [], bonusPaid: false };
  }
  if (!state.daily.stationsUsed) state.daily.stationsUsed = [];
  if (!state.daily.challenges || state.daily.challenges.length === 0) rollDay(true);
  return state.daily;
}

// ---------- יום חדש ----------
export function rollDay(silent = false) {
  if (!state.daily) state.daily = { dayIndex: 0, challenges: [], stationsUsed: [], bonusPaid: false };
  const d = state.daily;
  d.dayIndex++;
  d.stationsUsed = [];
  d.bonusPaid = false;
  // שלושה סוגים שונים
  const pool = TYPE_KEYS.slice();
  d.challenges = [];
  for (let i = 0; i < 3 && pool.length; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    d.challenges.push(makeChallenge(pool.splice(idx, 1)[0]));
  }
  save();
  if (!silent) {
    sfx.mission();
    toast('🌅 יום חדש — שלושה אתגרים חדשים מחכים לך', 'gold');
  }
}

export function challengeText(c) {
  return TYPES[c.type].text(c.goal);
}

export function challengeProgress(c) {
  const t = TYPES[c.type];
  const cur = Math.max(0, t.metric(state) - (c.base || 0));
  return { cur: Math.min(c.goal, cur), goal: c.goal };
}

// נקרא אחרי כל אירוע משמעותי (סוף סט, מדליה, כסף)
export function checkDaily() {
  const d = dailyState();
  let changed = false;
  for (const c of d.challenges) {
    if (c.done) continue;
    const p = challengeProgress(c);
    if (p.cur >= p.goal) {
      c.done = true;
      state.money += c.reward;
      state.stats.moneyEarned += c.reward;
      sfx.mission();
      toast(`✅ אתגר הושלם: ${challengeText(c)} — +${c.reward.toLocaleString('he-IL')}₪`, 'green');
      changed = true;
    }
  }
  // בונוס השלמת כל השלושה
  if (!d.bonusPaid && d.challenges.length && d.challenges.every(c => c.done)) {
    d.bonusPaid = true;
    const bonus = d.challenges.reduce((s, c) => s + c.reward, 0);
    state.money += bonus;
    state.stats.moneyEarned += bonus;
    sfx.house();
    toast(`🎉 כל אתגרי היום הושלמו — בונוס ${bonus.toLocaleString('he-IL')}₪!`, 'gold');
    changed = true;
  }
  if (changed) save();
  return changed;
}

// תחנה שהתאמנו בה היום (לאתגר "מכשירים שונים")
export function noteStationUsed(group) {
  const d = dailyState();
  if (!d.stationsUsed.includes(group)) {
    d.stationsUsed.push(group);
    save();
  }
}

// ---------- רצף ימים אמיתי ----------
function todayKey() {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

export function streakState() {
  if (!state.streak) state.streak = { days: 0, lastDate: null };
  return state.streak;
}

// נקרא פעם אחת בעליית המשחק
export function touchStreak() {
  const s = streakState();
  const today = todayKey();
  if (s.lastDate === today) return { changed: false, days: s.days };

  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  const yKey = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, '0')}-${String(yest.getDate()).padStart(2, '0')}`;

  s.days = (s.lastDate === yKey) ? s.days + 1 : 1;
  s.lastDate = today;
  save();
  return { changed: true, days: s.days };
}

// מכפיל הכסף מהרצף (1.0 ומעלה)
export function streakMultiplier() {
  const s = streakState();
  return 1 + Math.min(Math.max(0, s.days - 1), MAX_STREAK_BONUS) * STREAK_STEP;
}

export function streakPercent() {
  return Math.round((streakMultiplier() - 1) * 100);
}
