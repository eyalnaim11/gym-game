// ===== הגדרות המשחק — נשמרות בנפרד מהשמירה של ההתקדמות =====
// בכוונה לא חלק מ-state.js: מחיקת שמירה ("התחל מחדש") לא אמורה לאפס
// את עוצמת הקול או את רגישות העכבר.

const KEY = 'gymlife-settings-v1';

const DEFAULTS = {
  music: 0.5,        // 0..1
  sfx: 0.7,          // 0..1
  sensitivity: 1.0,  // 0.3..2.5 מכפיל רגישות עכבר
  quality: 'high',   // low | medium | high
  showFps: false,
  screenShake: true,
};

export const settings = load();

function load() {
  const s = { ...DEFAULTS };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      for (const k of Object.keys(DEFAULTS)) {
        if (saved[k] !== undefined) s[k] = saved[k];
      }
    }
  } catch (e) { /* הגדרות פגומות — ברירות מחדל */ }
  return s;
}

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) {}
}

// מנויים שרוצים לדעת על שינוי (audio, renderer, HUD)
const listeners = [];
export function onSettingsChange(fn) { listeners.push(fn); }

export function setSetting(key, value) {
  if (!(key in DEFAULTS)) return;
  settings[key] = value;
  saveSettings();
  for (const fn of listeners) fn(key, value);
}

// ---------- החלת איכות גרפית על הרנדרר ----------
export const QUALITY_PRESETS = {
  low:    { pixelRatio: 1,   shadows: false, shadowType: null,             label: 'נמוכה — הכי חלק' },
  medium: { pixelRatio: 1.5, shadows: true,  shadowType: 'basic',          label: 'בינונית' },
  high:   { pixelRatio: 2,   shadows: true,  shadowType: 'soft',           label: 'גבוהה — הכי יפה' },
};

export function applyQuality(renderer, THREE) {
  const q = QUALITY_PRESETS[settings.quality] || QUALITY_PRESETS.high;
  renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatio));
  renderer.shadowMap.enabled = q.shadows;
  if (q.shadows) {
    renderer.shadowMap.type = q.shadowType === 'soft' ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
  }
  // שינוי הגדרות צל דורש קומפילציה מחדש של החומרים שכבר נבנו
  renderer.shadowMap.needsUpdate = true;
}
