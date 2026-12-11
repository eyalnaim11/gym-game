// ===== GYM LIFE — הקובץ הראשי =====
import * as THREE from 'three';
import { loadHDRI } from './assets.js';
import { buildWorld, updateOutdoor } from './world.js';
import { initPlayer, updatePlayer, updateCamera, onMouseMove, player,
         startExercise, stopExercise, applyMuscles, keys, clearKeys, enterPool, exitPool } from './player.js';
import { settings, setSetting, applyQuality, onSettingsChange } from './settings.js';
import { isPaused, openPause, closePause, togglePause, setPauseCallbacks } from './pause.js';
import { state, save } from './state.js';
import { initAudio, sfx, toggleMusic } from './audio.js';
import { minigame, startSet, endSet, updateMinigame, minigameKey, minigameCancelHold, canStartSet } from './minigame.js';
import { updateHUD, tickMoneyDisplay, showPrompt, hidePrompt, toast,
         openKitchen, openWardrobe, openLaptop, openUpgrade,
         modalOpen, closeModal, setUICallbacks, updateMissionHUD, updateDailyHUD } from './ui.js';
import { dailyState, rollDay, touchStreak, streakPercent } from './daily.js';
import { setPreviewHooks } from './preview.js';
import { checkMissions, initMissionBaseline, notifySwimEnter } from './missions.js';
import { openStats } from './screens.js';
import { MUSCLE_NAMES, ENERGY_MAX_BY_HOUSE, HOUSES } from './config.js';

const canvas = document.getElementById('game-canvas');

// ---------- רנדרר — מכוון לביצועים גבוהים ----------
const renderer = new THREE.WebGLRenderer({
  canvas, antialias: true, powerPreference: 'high-performance', stencil: false,
});
renderer.setSize(innerWidth, innerHeight);
applyQuality(renderer, THREE);  // pixelRatio + צללים לפי ההגדרה השמורה
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0c10);

const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 1.6, 4);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- טעינה ----------
let world = null;
let started = false;

let characterReady = false;

async function boot() {
  const loadEl = document.getElementById('title-load');
  try {
    loadEl.textContent = 'טוען תאורה...';
    await loadHDRI(renderer, scene);
    loadEl.textContent = 'בונה את הבית...';
    world = buildWorld(scene);
    initMissionBaseline();
    dailyState();          // מייצר אתגרים אם אין (משחק חדש / גרסה קודמת)
    updateHUD(); updateMissionHUD(); updateDailyHUD();
    loadEl.textContent = '';

    if (state.avatarId) {
      // דמות כבר נבחרה בעבר — טוענים ישר
      await loadAvatar(state.avatarId);
    } else {
      // משחק חדש — בחירת דמות
      document.getElementById('avatar-picker').style.display = 'block';
      loadEl.textContent = 'בחר דמות כדי להתחיל';
    }
  } catch (e) {
    console.error(e);
    loadEl.textContent = 'שגיאה בטעינה: ' + e.message;
  }
}

async function loadAvatar(id) {
  const loadEl = document.getElementById('title-load');
  loadEl.textContent = 'טוען דמות...';
  await initPlayer(scene, id);
  player.pos.copy(world.spawn);
  player.yaw = Math.PI;
  characterReady = true;
  loadEl.textContent = '';
  const btn = document.getElementById('start-btn');
  btn.classList.add('ready');
  btn.textContent = state.stats.sets > 0 ? 'המשך משחק' : 'שחק';
}
boot();

// בחירת דמות
document.querySelectorAll('.avatar-card').forEach(card => {
  card.addEventListener('click', async () => {
    if (characterReady) return; // אי אפשר להחליף אחרי טעינה
    document.querySelectorAll('.avatar-card').forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
    state.avatarId = parseInt(card.dataset.avatar);
    save();
    await loadAvatar(state.avatarId);
  });
});

document.getElementById('start-btn').addEventListener('click', () => {
  if (!characterReady) return;
  initAudio();
  document.getElementById('title-screen').classList.add('hidden');
  document.getElementById('hud').style.display = 'block';
  started = true;
  canvas.requestPointerLock();

  // רצף ימים אמיתי — נבדק פעם אחת בכניסה למשחק
  const st = touchStreak();
  if (st.changed && st.days > 1) {
    toast(`🔥 יום ${st.days} ברצף! מכפיל הכסף שלך: +${streakPercent()}%`, 'gold');
  }
  updateDailyHUD();
});

// ---------- עכבר ----------
function lockPointer() {
  if (started && !modalOpen && !isPaused() && document.pointerLockElement !== canvas) {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => {}); // דפדפן שדוחה נעילה (למשל מיד אחרי יציאה) — לא שגיאה בקונסול
  }
}
canvas.addEventListener('click', lockPointer);
document.addEventListener('mousemove', e => {
  if (document.pointerLockElement === canvas && !player.exercising) {
    onMouseMove(e.movementX, e.movementY);
  }
});

// יציאה מנעילת העכבר בלי שביקשנו (המשתמש לחץ Esc) = בקשה להשהות.
// זו הדרך היחידה האמינה לתפוס Esc, כי הדפדפן חוטף אותו לעצמו לשחרור הנעילה.
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) return;   // נכנסנו לנעילה — לא רלוונטי
  if (!started || modalOpen || isPaused()) return;      // יציאה מכוונת (מודאל/כבר מושהה)
  openPause();
});

setPauseCallbacks({ onResume: () => lockPointer() });

// מצב תצוגה: בונה מחדש את העולם לבית שנבחר (או חזרה לבית האמיתי) ומציב
// את השחקן בנקודת הכניסה. יוצאים קודם מכל אימון/שחייה כדי לא להישאר
// קשורים לציוד או לבריכה שנהרסו.
setPreviewHooks({
  onWorldChange() {
    if (minigame.active) endSet(false);
    if (player.exercising) stopExercise(world);
    if (player.swimming) player.swimming = null;
    player.transition = null;
    world = buildWorld(scene);
    player.pos.copy(world.spawn);
    player.yaw = Math.PI;
    player.camYaw = Math.PI;
    updateHUD(); updateMissionHUD(); updateDailyHUD();
  },
});

// ---------- השהיה אוטומטית כשעוברים לחלון אחר ----------
// בלי זה: מקש שהיה לחוץ ברגע המעבר נשאר "תקוע" (הדמות ממשיכה לרוץ לבד),
// והמשחק ממשיך לצרוך סוללה ברקע.
function autoPause() {
  clearKeys();
  minigameCancelHold();   // מקש שהוחזק ברגע ההשהיה לא ייחשב כשחרור/פספוס
  if (started && !modalOpen) openPause();
}
addEventListener('blur', autoPause);
document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });

// ---------- אינטראקציה ----------
let nearInteractable = null;

function findInteractable() {
  if (!world) return null;
  let best = null, bestD = Infinity;
  for (const it of world.interactables) {
    const d = Math.hypot(player.pos.x - it.pos.x, player.pos.z - it.pos.z);
    if (d < it.radius && d < bestD) { best = it; bestD = d; }
  }
  return best;
}

function interact(it) {
  if (it.type === 'station') {
    if (!canStartSet()) {
      sfx.denied();
      toast('⚡ אין מספיק אנרגיה — לך לאכול משהו במטבח!');
      return;
    }
    startExercise(it);
    startSet(it.group);
  } else if (it.type === 'pool') {
    if (player.swimming) exitPool(world);
    else { enterPool(it, world); notifySwimEnter(); }
  } else {
    document.exitPointerLock();
    if (it.type === 'kitchen') openKitchen();
    else if (it.type === 'wardrobe') openWardrobe();
    else if (it.type === 'laptop') openLaptop();
  }
}

// ---------- מקלדת ----------
addEventListener('keydown', e => {
  if (!started) return;
  // רווח, חצים ו-Tab מזיזים פוקוס/גוללים כברירת מחדל — במשחק הם מקשי פעולה
  if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();

  // תפריט השהיה — קודם לכל שאר הטיפול
  if (isPaused()) {
    if (e.code === 'Escape') closePause();
    return;
  }

  if (modalOpen) {
    if (e.code === 'Escape') closeModal();
    return;
  }

  if (player.exercising) {
    if (e.code === 'Escape') {
      if (minigame.active) endSet(false);
      stopExercise(world);
      toast('אימון הופסק');
      return;
    }
    // כל שאר המקשים עוברים למיני-משחק של התחנה. repeat=false כדי ש"החזקה"
    // של מקש לא תיספר כאלף לחיצות (חשוב במשחקי טעינה/החזקה).
    if (!e.repeat) minigameKey(e.code, true);
    return;
  }

  if (e.code === 'KeyE' && nearInteractable) interact(nearInteractable);
  if (e.code === 'KeyR' && nearInteractable && nearInteractable.type === 'station') {
    document.exitPointerLock();
    openUpgrade(nearInteractable.group);
  }
  if (e.code === 'KeyM') {
    const on = toggleMusic();
    toast(on ? '🎵 מוזיקה פועלת' : '🔇 מוזיקה כבויה');
  }
  if (e.code === 'KeyF') setSetting('showFps', !settings.showFps);
  if (e.code === 'Tab') { document.exitPointerLock(); openStats(); }
  if (e.code === 'Escape') togglePause();
});

// שחרור מקש — נחוץ למיני-משחקים שמבוססים על החזקה ושחרור (חזה, רגליים)
addEventListener('keyup', e => {
  if (!started) return;
  if (player.exercising) minigameKey(e.code, false);
});

// מד ה-FPS נשלט מההגדרות (מקש F או תפריט ההשהיה) — מקור אמת אחד
function applyFpsVisibility() {
  document.getElementById('fps').style.display = settings.showFps ? 'block' : 'none';
}
onSettingsChange(key => {
  if (key === 'showFps') applyFpsVisibility();
  if (key === 'quality') applyQuality(renderer, THREE);
});
applyFpsVisibility();

// ---------- חיבור מערכות ----------
minigame.onLevelUp = (group, lv) => {
  sfx.levelup();
  toast(`💪 ${MUSCLE_NAMES[group]} עלו לרמה ${lv}!`, 'green');
  applyMuscles();
  checkMissions();
};
minigame.onSetDone = (completed) => {
  stopExercise(world);
  applyMuscles();
  checkMissions();
};

setUICallbacks({
  onModalClosed() { lockPointer(); },
  onHouseBought(tier) {
    const fade = document.getElementById('fade');
    fade.classList.add('on');
    setTimeout(() => {
      // הבריכה הישנה נהרסת בבנייה מחדש — מי ששחה בה היה נשאר "שוחה באוויר"
      // עם גבולות של בריכה שכבר לא קיימת. יוצאים מהמים לפני שבונים.
      if (player.swimming) { player.swimming = null; player.transition = null; }
      world = buildWorld(scene);
      player.pos.copy(world.spawn);
      player.yaw = Math.PI;
      state.energy = ENERGY_MAX_BY_HOUSE[tier];
      updateHUD();
      fade.classList.remove('on');
      toast(`🏠 ברוך הבא ל${HOUSES[tier].name}!`, 'gold');
      checkMissions();
    }, 650);
  },
  onEquipmentUpgraded() {
    // גם כאן הבריכה נבנית מחדש (שדרוג "אימון שחייה" הוא שדרוג בריכה) —
    // אותה סיבה בדיוק: לא להשאיר את השחקן קשור לגבולות בריכה שנהרסה
    const wasSwimming = !!player.swimming;
    if (wasSwimming) { player.swimming = null; player.transition = null; }
    world = buildWorld(scene); // בונה מחדש כדי להציג את הציוד החדש
    if (wasSwimming) player.pos.copy(world.spawn);
    checkMissions();
  },
});

// ---------- לולאת המשחק ----------
const clock = new THREE.Clock();
let fpsFrames = 0, fpsTimer = 0;
let hudTimer = 0;
let lastTimeOfDay = null;   // לזיהוי מעבר יום (timeOfDay מתאפס מ-~1 ל-~0)

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!world || !player.model) { renderer.render(scene, camera); return; }

  // מושהה: מציירים את הפריים האחרון (רואים את העולם מאחורי התפריט) בלי לקדם דבר
  if (isPaused()) { renderer.render(scene, camera); return; }

  const inputEnabled = started && !modalOpen;
  updatePlayer(dt, world, inputEnabled);
  updateOutdoor(world, dt, player.pos);
  updateCamera(camera, dt, world);
  updateMinigame(dt);
  tickMoneyDisplay(dt);

  // התחדשות אנרגיה איטית
  const maxE = ENERGY_MAX_BY_HOUSE[state.houseTier];
  if (state.energy < maxE) {
    state.energy = Math.min(maxE, state.energy + dt * 0.5);
  }

  // יום חדש בעולם (מחזור יום-לילה מלא) — מגרילים אתגרים חדשים
  if (world.outdoor) {
    const tod = world.outdoor.timeOfDay;
    if (lastTimeOfDay !== null && tod < lastTimeOfDay - 0.5) { rollDay(); updateDailyHUD(); }
    lastTimeOfDay = tod;
  }

  hudTimer += dt;
  if (hudTimer > 0.35) { hudTimer = 0; updateHUD(); updateDailyHUD(); }

  // פרומפט אינטראקציה — עבור הבריכה מרעננים את הטקסט כל פריים (לא רק בשינוי זהות
  // האינטראקטיב), כי אותה נקודת שער משמשת גם לכניסה וגם ליציאה ו-player.swimming
  // יכול להתחלף בלי ש-nearInteractable עצמו משתנה
  if (started && !player.exercising && !modalOpen) {
    const it = findInteractable();
    if (it) {
      let label = it.label();
      if (it.type === 'station') label += '   |   R לשדרוג';
      if (it.type === 'pool') label = player.swimming ? 'יציאה מהבריכה' : 'כניסה לבריכה';
      showPrompt(label);
    } else if (nearInteractable) {
      hidePrompt();
    }
    nearInteractable = it;
  } else if (nearInteractable) {
    nearInteractable = null; hidePrompt();
  }

  // מד FPS
  fpsFrames++; fpsTimer += dt;
  if (fpsTimer >= 0.5) {
    const fps = Math.round(fpsFrames / fpsTimer);
    if (settings.showFps) document.getElementById('fps').textContent = fps + ' FPS';
    fpsFrames = 0; fpsTimer = 0;
  }

  renderer.render(scene, camera);
}
loop();

// שמירה תקופתית + ביציאה
setInterval(save, 5000);
addEventListener('beforeunload', save);

// גישת דיבאג (לא מזיק להשאיר)
window.__game = {
  player, state, scene, camera, renderer, minigame, applyMuscles, keys,
  get world() { return world; },
  get started() { return started; },
  get near() { return nearInteractable && nearInteractable.id; },
};
