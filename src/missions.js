// ===== משימות והישגים =====
import { MISSIONS, ACHIEVEMENTS, MUSCLES } from './config.js';
import { state, save, muscleLevel } from './state.js';
import { sfx } from './audio.js';
import { toast, updateMissionHUD } from './ui.js';

// מדדים אבסולוטיים / מצטברים
const METRICS = {
  sets_arms:   s => s.stats.setsByGroup.arms,
  sets_any:    s => s.stats.sets,
  perfects:    s => s.stats.perfects,
  buy_food:    s => s.stats.foodsBought,
  buy_outfit:  s => s.stats.outfitsBought,
  all_groups:  s => MUSCLES.filter(m => s.stats.setsByGroup[m] > 0).length,
  muscle_level:s => Math.max(...MUSCLES.map(m => muscleLevel(m))),
  all_level:   s => Math.min(...MUSCLES.map(m => muscleLevel(m))),
  upgrades:    s => MUSCLES.filter(m => s.equipment[m] >= 2).length,
  upgrades_max:s => MUSCLES.filter(m => s.equipment[m] >= 3).length,
  house:       s => s.houseTier,
  // ===== מדדים חדשים — אחוזת החלומות (שלב ה) =====
  trail_lap:      s => s.stats.trailLaps || 0,
  swim_enter:     s => s.stats.swimEnters || 0,
  money_total:    s => s.stats.moneyEarned,
  sets_pullup:    s => s.stats.setsByGroup.pullup || 0,
  sets_bag:       s => s.stats.setsByGroup.bag || 0,
  treadmill_dist: s => s.stats.treadmillDist || 0,
  sets_swim:      s => s.stats.setsByGroup.swim || 0,
  reps_total:     s => s.stats.reps,
};
// מדדים שסופרים "מאז תחילת המשימה" (מצטברים)
const BASELINED = new Set([
  'sets_arms', 'sets_any', 'perfects', 'buy_food', 'buy_outfit',
  'trail_lap', 'swim_enter', 'sets_pullup', 'sets_bag', 'treadmill_dist', 'sets_swim',
]);

export function currentMission() {
  return MISSIONS[state.missionIndex] || null;
}

export function missionProgress() {
  const m = currentMission();
  if (!m) return null;
  const raw = METRICS[m.type](state);
  const base = BASELINED.has(m.type) ? (state.missionBaseline || 0) : 0;
  return { cur: Math.min(m.goal, Math.max(0, raw - base)), goal: m.goal };
}

export function initMissionBaseline() {
  const m = currentMission();
  if (m && state.missionBaseline === undefined) {
    state.missionBaseline = BASELINED.has(m.type) ? METRICS[m.type](state) : 0;
  }
}

// נקרא אחרי כל אירוע משמעותי
export function checkMissions() {
  const m = currentMission();
  if (m) {
    const p = missionProgress();
    if (p.cur >= p.goal) {
      state.money += m.reward;
      state.stats.moneyEarned += m.reward;
      state.missionIndex++;
      const next = currentMission();
      state.missionBaseline = next && BASELINED.has(next.type) ? METRICS[next.type](state) : 0;
      sfx.mission();
      toast(`🎯 משימה הושלמה! +${m.reward}₪`, 'gold');
      save();
    }
  }
  // הישגים
  for (const a of ACHIEVEMENTS) {
    if (!state.achievementsDone.includes(a.id) && a.check(state)) {
      state.achievementsDone.push(a.id);
      state.money += a.reward;
      state.stats.moneyEarned += a.reward;
      sfx.levelup();
      toast(`🏆 הישג: ${a.text} — +${a.reward}₪`, 'green');
      save();
    }
  }
  updateMissionHUD();
}

// ===== נקודות אירוע נקיות — לקריאה מתוך outdoor.js/pool.js (בעותק האמיתי) =====
// כאן (בעותק הבידוד) אין עדיין מימוש בפועל לשביל היער / כניסה לבריכה,
// אז שתי הפונקציות האלה חשופות כ-"תשתית מוכנה": ההטמעה האמיתית (סוכן הבריכה/עולם)
// צריכה לקרוא להן ברגע המתאים — notifyTrailLap() כל פעם שהשחקן משלים הקפה מלאה בשביל,
// notifySwimEnter() כל פעם שהשחקן נכנס לשחות בבריכה (אפשר בכל כניסה — הבייסליין של המשימה
// דואג ש"בפעם הראשונה" יעבוד נכון גם אם קוראים לזה שוב ושוב).
export function notifyTrailLap() {
  state.stats.trailLaps = (state.stats.trailLaps || 0) + 1;
  checkMissions();
  save();
}
export function notifySwimEnter() {
  state.stats.swimEnters = (state.stats.swimEnters || 0) + 1;
  checkMissions();
  save();
}
