// ===== תפריט השהיה + מסך ההגדרות =====
// המודול הזה מחזיק רק את הממשק. את עצירת הלולאה בפועל עושה main.js
// דרך isPaused() — כך שאין תלות מעגלית ואין שכפול של מצב.

import { settings, setSetting, QUALITY_PRESETS } from './settings.js';
import { pauseAudio, resumeAudio, sfx } from './audio.js';
import { resetSave } from './state.js';
import { enterPreview, exitPreview, isPreview, previewableTiers } from './preview.js';
import { HOUSES } from './config.js';

const $ = id => document.getElementById(id);

let paused = false;
let onResume = null;   // main.js מזריק: מה לעשות כשחוזרים למשחק (נעילת עכבר וכו')

export function isPaused() { return paused; }
export function setPauseCallbacks(cb) { onResume = cb.onResume; }

export function openPause() {
  if (paused) return;
  paused = true;
  syncUI();
  syncPreviewUI();
  $('pause-wrap').classList.add('on');
  pauseAudio();
}

export function closePause() {
  if (!paused) return;
  paused = false;
  $('pause-wrap').classList.remove('on');
  resumeAudio();
  if (onResume) onResume();
}

export function togglePause() {
  if (paused) closePause(); else openPause();
}

// ---------- סנכרון הפקדים למצב השמור ----------
function syncUI() {
  $('set-music').value = Math.round(settings.music * 100);
  $('val-music').textContent = Math.round(settings.music * 100) + '%';
  $('set-sfx').value = Math.round(settings.sfx * 100);
  $('val-sfx').textContent = Math.round(settings.sfx * 100) + '%';
  $('set-sens').value = Math.round(settings.sensitivity * 100);
  $('val-sens').textContent = settings.sensitivity.toFixed(1);
  segSync('set-quality', 'q', settings.quality);
  segSync('set-shake', 'v', settings.screenShake ? '1' : '0');
  segSync('set-fps', 'v', settings.showFps ? '1' : '0');
}

function segSync(id, attr, value) {
  for (const b of $(id).querySelectorAll('button')) {
    b.classList.toggle('on', b.dataset[attr] === String(value));
  }
}

// ---------- חיווט הפקדים ----------
$('set-music').addEventListener('input', e => {
  const v = +e.target.value / 100;
  setSetting('music', v);
  $('val-music').textContent = Math.round(v * 100) + '%';
});
$('set-sfx').addEventListener('input', e => {
  const v = +e.target.value / 100;
  setSetting('sfx', v);
  $('val-sfx').textContent = Math.round(v * 100) + '%';
});
$('set-sfx').addEventListener('change', () => sfx.ui()); // דגימה לשמיעה אחרי שחרור העכבר
$('set-sens').addEventListener('input', e => {
  const v = +e.target.value / 100;
  setSetting('sensitivity', v);
  $('val-sens').textContent = v.toFixed(1);
});

$('set-quality').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || !QUALITY_PRESETS[b.dataset.q]) return;
  setSetting('quality', b.dataset.q);
  segSync('set-quality', 'q', b.dataset.q);
  sfx.ui();
});
$('set-shake').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  setSetting('screenShake', b.dataset.v === '1');
  segSync('set-shake', 'v', b.dataset.v);
  sfx.ui();
});
$('set-fps').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  setSetting('showFps', b.dataset.v === '1');
  segSync('set-fps', 'v', b.dataset.v);
  sfx.ui();
});

$('pause-resume').addEventListener('click', () => closePause());

// ---------- מצב תצוגה ----------
// כשמצב התצוגה פעיל הכפתור הופך ל"סיים תצוגה"; אחרת הוא פותח רשימת בתים להצצה.
function syncPreviewUI() {
  const btn = $('pause-preview');
  const picker = $('preview-picker');
  const tiers = previewableTiers();
  if (isPreview()) {
    btn.textContent = '↩︎ סיים תצוגה וחזור למשחק שלי';
    btn.style.display = '';
    picker.classList.remove('on');
    picker.innerHTML = '';
    return;
  }
  picker.classList.remove('on');
  picker.innerHTML = '';
  if (tiers.length === 0) {
    btn.style.display = 'none';   // כבר יש לך את הבית הכי גדול
    return;
  }
  btn.style.display = '';
  btn.textContent = '👀 הצץ בבית שעוד לא קנית';
}

function buildPicker() {
  const picker = $('preview-picker');
  picker.innerHTML = '<div id="preview-note">מסתובבים בבית בלי לקנות אותו. הכסף, הרמות וההתקדמות שלך לא משתנים בכלל.</div>';
  for (const t of previewableTiers()) {
    const h = HOUSES[t];
    const b = document.createElement('button');
    b.className = 'pv-btn';
    b.innerHTML = `<span class="pv-ico">${h.icon}</span>
      <span class="pv-nm">${h.name}</span>
      <span class="pv-cost">${h.cost.toLocaleString('he-IL')}₪</span>`;
    b.addEventListener('click', () => {
      enterPreview(t);
      closePause();
    });
    picker.appendChild(b);
  }
  picker.classList.add('on');
}

$('pause-preview').addEventListener('click', () => {
  sfx.ui();
  if (isPreview()) { exitPreview(); syncPreviewUI(); closePause(); return; }
  if ($('preview-picker').classList.contains('on')) { $('preview-picker').classList.remove('on'); return; }
  buildPicker();
});

// אתחול שמירה — דורש לחיצה שנייה לאישור, כמו במסך הנדל"ן
let resetArmed = false;
$('pause-reset').addEventListener('click', e => {
  if (!resetArmed) {
    resetArmed = true;
    e.target.textContent = 'בטוח? לחיצה נוספת תמחק הכל';
    e.target.style.color = '#ff7a6b';
    setTimeout(() => {
      resetArmed = false;
      e.target.textContent = 'התחל משחק מחדש (מוחק הכל)';
      e.target.style.color = '';
    }, 4000);
    return;
  }
  resetSave();
});
