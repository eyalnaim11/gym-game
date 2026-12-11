// ===== מנהל הסט =====
// הקובץ הזה לא מכיל מכניקה של משחק. הוא מנהל את הסט (אנרגיה, חזרות, כסף, XP,
// ציון ומדליה) ומריץ את המיני-משחק של התחנה מתוך src/minigames/.
// כל מיני-משחק מדווח איכות 0..1 לכל חזרה — וכאן זה הופך לכסף, XP ואנימציה.
import { state, save, muscleLevel } from './state.js';
import { REP_MONEY, ENERGY_PER_SET, XP_PER_REP, XP_PERFECT_BONUS,
         HOUSES, STATIONS, NEW_STATIONS, MUSCLE_MAX_LEVEL } from './config.js';
import { sfx, setMusicIntensity } from './audio.js';
import { doRep } from './player.js';
import { moneyPopup, updateHUD, showSetSummary, flashPerfect, shakeScreen, burstParticles, toast, ltr } from './ui.js';
import { getMinigame } from './minigames/index.js';
import { fitCanvas } from './minigames/draw.js';
import { medalForScore, medalIndex, submitScore } from './medals.js';
import { activeRival, resolveChallenge } from './rivals.js';
import { streakMultiplier, noteStationUsed, checkDaily } from './daily.js';

export const PERFECT_Q = 0.85;   // מאיזו איכות חזרה נחשבת "מושלמת"

export const minigame = {
  active: false, group: null,
  reps: 0, totalReps: 8, combo: 0,
  setEarned: 0, setXp: 0,
  qualitySum: 0, qualityCount: 0, missCount: 0,
  onLevelUp: null, onSetDone: null, onRepScored: null,
};

let game = null;          // המופע של המיני-משחק הנוכחי
let def = null;           // ההגדרה שלו (כותרת/רמז/מספר חזרות)
let ending = false;       // מונע קלט בין החזרה האחרונה לסיום הסט
let setToken = 0;         // מזהה סט — מבטל סיום מושהה של סט שכבר נסגר

const el = {
  root: document.getElementById('minigame'),
  name: document.getElementById('mg-name'),
  reps: document.getElementById('mg-reps'),
  combo: document.getElementById('mg-combo'),
  hint: document.getElementById('mg-hint'),
  canvas: document.getElementById('mg-canvas'),
  stage: document.getElementById('mg-stage'),
  rival: document.getElementById('mg-rival'),
  rivalEmoji: document.getElementById('mgr-emoji'),
  rivalMine: document.getElementById('mgr-mine'),
  rivalMark: document.getElementById('mgr-mark'),
  rivalText: document.getElementById('mgr-text'),
};

// פס היריב: מילוי = הציון שלי כרגע, סימון = ציון היעד שלו
function updateRivalBar() {
  if (!minigame.rival) return;
  const sc = setScore();
  el.rivalMine.style.width = Math.min(100, sc) + '%';
  const lead = sc >= minigame.rival.target;
  el.rivalText.textContent = `${ltr(String(sc))} מול ${ltr(String(minigame.rival.target))}`;
  el.rivalText.style.color = lead ? '#59d98c' : '#ff7a6b';
}

export function canStartSet() {
  return state.energy >= ENERGY_PER_SET;
}

// קושי 0..1 — נגזר מהרמה של השרירים בתחנה ומרמת הציוד.
// שחקן מתחיל מקבל משחק נדיב; שחקן מתקדם מקבל חלונות צרים ומהירות גבוהה.
function difficultyFor(group) {
  const st = NEW_STATIONS[group];
  const keys = st ? Object.keys(st.muscles) : [group];
  let lv = 0;
  for (const k of keys) lv += muscleLevel(k);
  lv /= keys.length;
  const eq = (state.equipment[group] || 1) - 1;
  return Math.max(0, Math.min(1, (lv / MUSCLE_MAX_LEVEL) * 0.78 + (eq / 2) * 0.22));
}

export function startSet(group) {
  setToken++;
  state.energy -= ENERGY_PER_SET;
  def = getMinigame(group);
  minigame.active = true;
  minigame.group = group;
  minigame.reps = 0;
  minigame.totalReps = def.reps || 8;
  minigame.combo = 0;
  minigame.setEarned = 0; minigame.setXp = 0;
  minigame.qualitySum = 0; minigame.qualityCount = 0; minigame.missCount = 0;
  ending = false;

  game = def.create(makeApi(group));

  // תחרות פעילה בתחנה הזאת? מציגים פס יריב חי לאורך כל הסט
  const riv = activeRival();
  minigame.rival = (riv && riv.group === group) ? riv : null;
  el.rival.classList.toggle('on', !!minigame.rival);
  if (minigame.rival) {
    el.rivalEmoji.textContent = minigame.rival.emoji;
    el.rivalMark.style.left = minigame.rival.target + '%';
  }
  updateRivalBar();

  el.name.textContent = (STATIONS[group] || NEW_STATIONS[group]).exercise + ' — ' + def.title;
  el.hint.textContent = def.hint;
  el.root.style.display = 'block';
  sfx.ui();
  updateMGUI();
  updateHUD();
  save();
}

// ---------- הממשק שהמיני-משחק מקבל ----------
function makeApi(group) {
  return {
    difficulty: difficultyFor(group),
    get repIndex() { return minigame.reps; },
    get totalReps() { return minigame.totalReps; },
    sfx,
    rep: (q) => scoreRep(group, Math.max(0, Math.min(1, q))),
    miss: (msg) => scoreMiss(msg),
  };
}

// ---------- חזרה מוצלחת ----------
function scoreRep(group, q) {
  if (!minigame.active || ending) return;
  const newStation = NEW_STATIONS[group];
  const eq = state.equipment[group] || 1;
  const houseMult = HOUSES[state.houseTier].incomeMult;
  const perfect = q >= PERFECT_Q;

  // איכות → תשלום רציף: חזרה מדויקת שווה בדיוק כמו "מושלם" בגרסה הישנה (×2)
  const qualityMult = 0.5 + q * 1.5;
  const payMult = newStation ? (newStation.payMult || 1) : 1;
  const xpMult = newStation ? (newStation.xpMult || 1) : 1;
  const money = Math.round(REP_MONEY[eq] * houseMult * qualityMult * payMult * streakMultiplier());
  const xpTotal = Math.max(1, Math.round(
    (XP_PER_REP[eq] * (0.7 + q * 0.6) + (perfect ? XP_PERFECT_BONUS : 0)) * xpMult));

  const muscleKeys = newStation ? Object.keys(newStation.muscles) : [group];
  const prevLevels = {};
  for (const mk of muscleKeys) prevLevels[mk] = muscleLevel(mk);

  minigame.combo++;
  state.money += money;
  state.stats.moneyEarned += money;

  if (newStation) {
    // הפרשי-שגיאה: שמירת שארית עשרונית לכל שריר כדי שיחס הפיצול יתכנס לאורך זמן
    if (!minigame._fxpRem) minigame._fxpRem = {};
    if (!minigame._fxpRem[group]) minigame._fxpRem[group] = {};
    const rem = minigame._fxpRem[group];
    for (const mk of muscleKeys) {
      const exact = xpTotal * newStation.muscles[mk] + (rem[mk] || 0);
      const share = Math.floor(exact);
      rem[mk] = exact - share;
      state.muscles[mk] += share;
    }
  } else {
    state.muscles[group] += xpTotal;
  }

  state.stats.reps++;
  if (perfect) state.stats.perfects++;

  doRep();

  if (perfect) {
    sfx.perfect(); sfx.coin(2);
    moneyPopup(`מושלם! +${money}₪`, 'perfect');
    flashPerfect(); shakeScreen(0.55); burstParticles(10);
  } else { sfx.rep(); sfx.coin(1); moneyPopup(`+${money}₪`); }
  moneyPopup(`+${xpTotal} XP`, 'xp');
  // המוזיקה מתגברת עם הקומבו
  setMusicIntensity(Math.min(1, minigame.combo / 8));

  for (const mk of muscleKeys) {
    const newLevel = muscleLevel(mk);
    if (newLevel > prevLevels[mk] && minigame.onLevelUp) minigame.onLevelUp(mk, newLevel);
  }

  minigame.reps++;
  minigame.setEarned += money;
  minigame.setXp += xpTotal;
  minigame.qualitySum += q;
  minigame.qualityCount++;
  if (minigame.onRepScored) minigame.onRepScored(q);

  if (minigame.reps >= minigame.totalReps) {
    ending = true;
    // הטוקן מוודא שהסיום המושהה שייך לסט הזה: אם השחקן לחץ Esc בחצי השנייה
    // שבין החזרה האחרונה לסיום, הסט כבר נסגר ואסור לסגור אותו שוב
    const token = setToken;
    setTimeout(() => { if (token === setToken) endSet(true); }, 520);
  }
  updateMGUI();
  updateRivalBar();
  updateHUD();
}

// ---------- חזרה כושלת ----------
function scoreMiss(msg) {
  if (!minigame.active || ending) return;
  minigame.combo = 0;
  minigame.missCount++;
  setMusicIntensity(0);   // הקומבו נשבר — המוזיקה חוזרת לרגיל
  minigame.qualitySum += 0;
  minigame.qualityCount++;
  sfx.miss();
  moneyPopup(msg || 'פספוס!', 'bad');
  if (minigame.onRepScored) minigame.onRepScored(0);
  updateMGUI();
  updateRivalBar();
}

// ---------- סיום סט ----------
export function endSet(completed) {
  setToken++;
  const wasActive = minigame.active;
  minigame.active = false;
  ending = false;
  game = null;
  el.root.style.display = 'none';
  if (completed && wasActive) {
    state.stats.sets++;
    state.stats.setsByGroup[minigame.group] = (state.stats.setsByGroup[minigame.group] || 0) + 1;
    if (minigame.combo > state.stats.bestCombo) state.stats.bestCombo = minigame.combo;
    if (minigame.group === 'treadmill') state.stats.treadmillDist = (state.stats.treadmillDist || 0) + 250;

    // ---------- ציון, מדליה ובונוס ----------
    const score = setScore();
    const medal = medalForScore(score);
    const bonus = Math.round(minigame.setEarned * medal.bonus);
    if (bonus > 0) {
      state.money += bonus;
      state.stats.moneyEarned += bonus;
      minigame.setEarned += bonus;
    }
    const res = submitScore(state, minigame.group, score, minigame.setEarned);
    minigame.lastScore = score;
    minigame.lastMedal = medal;

    const stMeta = STATIONS[minigame.group] || NEW_STATIONS[minigame.group];
    sfx.medal(medalIndex(score) - 1);
    showSetSummary(
      `${medal.icon} ${score}`,
      bonus > 0
        ? `${medal.name} — בונוס ${bonus}₪   |   סה"כ ${minigame.setEarned}₪   |   ${minigame.setXp} XP ל${stMeta.icon}`
        : `${minigame.setEarned}₪   |   ${minigame.setXp} XP ל${stMeta.icon}`
    );
    if (res.newScore && score > 0) toast(`⭐ שיא אישי חדש ב${stMeta.name}: ${score}`, 'gold');
    else if (res.newMedal) toast(`${medal.icon} מדליית ${medal.name} ראשונה ב${stMeta.name}!`, 'gold');

    // הכרעת תחרות מול יריב (אם הייתה כזאת בתחנה הזאת)
    const chal = resolveChallenge(minigame.group, score);
    // הפרס כבר נזקף ב-resolveChallenge; onSetDone שרץ בהמשך מרענן משימות ו-HUD
    if (chal) import('./rivals-screen.js').then(m => m.showChallengeResult(chal));

    // אתגרי היום — נבדקים אחרי שכל הנתונים של הסט כבר נזקפו
    noteStationUsed(minigame.group);
    checkDaily();
  }
  minigame.rival = null;
  el.rival.classList.remove('on');
  setMusicIntensity(0);
  save();
  if (minigame.onSetDone) minigame.onSetDone(completed);
}

// ציון הסט 0..100 — ממוצע איכות החזרות (פספוס = 0)
export function setScore() {
  if (!minigame.qualityCount) return 0;
  return Math.round((minigame.qualitySum / minigame.qualityCount) * 100);
}

// ---------- לולאה ----------
export function updateMinigame(dt) {
  if (!minigame.active || !game) return;
  game.update(dt);
  const { ctx, w, h } = fitCanvas(el.canvas);
  game.draw(ctx, w, h);
}

// ---------- קלט (מגיע מ-main.js, גם לחיצה וגם שחרור) ----------
export function minigameKey(code, down) {
  if (!minigame.active || !game || ending) return;
  game.key(code, down);
}

// כשמשהים באמצע סט, אירוע ה-keyup לא יגיע לעולם. בלי זה מיני-משחק של
// "החזק ושחרר" היה נשאר תקוע במצב טעינה אחרי החזרה מההשהיה.
// cancel() מבטל את ההחזקה בלי לתת ציון — השהיה לא אמורה להיחשב כפספוס.
export function minigameCancelHold() {
  if (!minigame.active || !game) return;
  if (game.cancel) game.cancel();
}

// מצב פנימי של המיני-משחק הפעיל — לבדיקות אוטומטיות בלבד
export function minigameDebug() {
  return game && game.debug ? game.debug() : null;
}

function updateMGUI() {
  el.reps.textContent = 'חזרה ' + ltr(`${Math.min(minigame.reps + 1, minigame.totalReps)} / ${minigame.totalReps}`);
  // ציון חי + המדליה שמגיעה לך כרגע — נותן סיבה להילחם על כל חזרה
  const sc = setScore();
  const med = medalForScore(sc);
  el.combo.textContent = minigame.combo >= 2
    ? `🔥 קומבו ×${minigame.combo}   ${med.icon} ${sc}`
    : (minigame.qualityCount ? `${med.icon} ${sc}` : '');
}
