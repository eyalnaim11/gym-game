// ===== מצב תצוגה: הצצה לבית שעדיין לא קנית, בלי לגעת בהתקדמות =====
// מגבים את כל המצב, מחליפים בית זמנית, ומכבים את השמירה. ביציאה מחזירים
// הכל בדיוק כמו שהיה. אם המשחק נסגר באמצע — כלום לא נשמר, כלומר ההתקדמות
// האמיתית נשארת שלמה גם אז.
import { state, setSaveEnabled, saveNow, replaceState } from './state.js';
import { HOUSES, ENERGY_MAX_BY_HOUSE } from './config.js';
import { toast } from './ui.js';
import { sfx } from './audio.js';

let backup = null;
let hooks = { onWorldChange: null };

export function setPreviewHooks(h) { Object.assign(hooks, h); }
export function isPreview() { return backup !== null; }

export function enterPreview(tier) {
  if (backup) return;
  backup = JSON.parse(JSON.stringify(state));
  setSaveEnabled(false);           // מכאן והלאה שום דבר לא נכתב לשמירה

  state.houseTier = tier;
  state.energy = ENERGY_MAX_BY_HOUSE[tier];
  // בתצוגה נותנים גם את הציוד המשודרג, כדי שרואים איך הבית באמת נראה
  for (const k of Object.keys(state.equipment)) state.equipment[k] = 3;

  document.getElementById('preview-bar').classList.add('on');
  document.getElementById('preview-name').textContent = HOUSES[tier].name;
  if (hooks.onWorldChange) hooks.onWorldChange();
  sfx.house();
  toast(`👀 מצב תצוגה — ${HOUSES[tier].name}. ההתקדמות שלך לא נשמרת ולא משתנה.`, 'gold');
}

export function exitPreview() {
  if (!backup) return;
  replaceState(backup);
  backup = null;
  setSaveEnabled(true);
  document.getElementById('preview-bar').classList.remove('on');
  if (hooks.onWorldChange) hooks.onWorldChange();
  saveNow();
  sfx.ui();
  toast('חזרת למשחק שלך — הכל בדיוק כמו שהיה', 'green');
}

// הבית הגבוה ביותר שאפשר להציץ בו (כל מה שעדיין לא בבעלותך)
export function previewableTiers() {
  const out = [];
  for (let i = state.houseTier + 1; i < HOUSES.length; i++) out.push(i);
  return out;
}
