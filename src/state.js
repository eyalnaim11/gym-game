// ===== מצב המשחק + שמירה אוטומטית =====
import { MUSCLES, levelFromXp } from './config.js';

const SAVE_KEY = 'gymlife-save-v1';

function freshState() {
  return {
    money: 60,
    energy: 100,
    houseTier: 0,
    avatarId: null,   // איזו דמות נבחרה במסך הפתיחה
    muscles: { arms: 0, chest: 0, legs: 0, core: 0 },  // xp
    equipment: { arms: 1, chest: 1, legs: 1, core: 1, pullup: 1, bag: 1, treadmill: 1, swim: 1 }, // רמה 1-3
    outfit: 0,
    outfitsOwned: [0],
    missionIndex: 0,
    achievementsDone: [],
    // שיאים אישיים לכל תחנה + ספירת מדליות (נוסף בגרסה 14)
    records: {},
    medalCounts: [0, 0, 0, 0, 0],
    rivals: { beaten: [], active: null },
    stats: {
      reps: 0, sets: 0, perfects: 0, moneyEarned: 0, bestCombo: 0,
      setsByGroup: { arms: 0, chest: 0, legs: 0, core: 0, pullup: 0, bag: 0, treadmill: 0, swim: 0 },
      upgradesBought: 0, foodsBought: 0, outfitsBought: 0,
      // ===== סטטיסטיקות אחוזת החלומות (שלב ה) =====
      trailLaps: 0, swimEnters: 0, treadmillDist: 0,
    },
  };
}

export const state = load();

function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      // מיזוג עם ברירות מחדל למקרה שנוספו שדות בגרסה חדשה
      const base = freshState();
      return deepMerge(base, s);
    }
  } catch (e) { console.warn('save load failed', e); }
  return freshState();
}

function deepMerge(base, over) {
  for (const k of Object.keys(over)) {
    if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && base[k]) {
      deepMerge(base[k], over[k]);
    } else {
      base[k] = over[k];
    }
  }
  return base;
}

// כשמצב התצוגה פעיל השמירה מושבתת לגמרי — אחרת הבית הזמני היה נדרס
// על ההתקדמות האמיתית (יש שמירה תקופתית כל 5 שניות ברקע)
let saveEnabled = true;
export function setSaveEnabled(on) {
  saveEnabled = on;
  if (!on) clearTimeout(saveTimer);
}
export function isSaveEnabled() { return saveEnabled; }

let saveTimer = null;
export function save() {
  if (!saveEnabled) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (!saveEnabled) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {}
  }, 400);
}

// כותב מיד, בלי השהיה — לשימוש ביציאה ממצב תצוגה
export function saveNow() {
  if (!saveEnabled) return;
  clearTimeout(saveTimer);
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {}
}

// מחליף את כל תוכן המצב *באותו אובייקט* — חשוב, כי כל המודולים מחזיקים
// הפניה אליו ולא ל-state חדש
export function replaceState(obj) {
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, JSON.parse(JSON.stringify(obj)));
}

export function resetSave() {
  localStorage.removeItem(SAVE_KEY);
  location.reload();
}

export function muscleLevel(group) {
  return levelFromXp(state.muscles[group]);
}

// רמה ממוצעת 0..1 לכל הגוף (לאפקטים כלליים)
export function overallFitness() {
  let sum = 0;
  for (const m of MUSCLES) sum += muscleLevel(m);
  return sum / (MUSCLES.length * 50);
}
