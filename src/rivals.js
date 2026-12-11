// ===== יריבים ותחרויות =====
// כל תחרות היא מרוץ ציון מול יריב: נכנסים לתחנה שהתחרות דורשת, עושים סט,
// והציון שלך נמדד מול הציון שלו. במהלך הסט רואים פס יריב חי שמתמלא לפי
// הקצב שלו — כך שברור בכל רגע אם אתה מוביל.
import { state, save } from './state.js';
import { STATIONS, NEW_STATIONS } from './config.js';

export const LEAGUES = [
  { id: 'rookie', name: 'ליגת מתחילים', icon: '🥊', unlockSets: 0,  color: '#6bb2ff' },
  { id: 'pro',    name: 'ליגת מתקדמים', icon: '🔥', unlockSets: 25, color: '#ffd76a' },
  { id: 'champ',  name: 'ליגת אלופים',  icon: '👑', unlockSets: 70, color: '#c78bff' },
];

// target = הציון שצריך לעבור. reward = פרס ניצחון.
export const RIVALS = [
  // --- מתחילים ---
  { id: 'r1', league: 'rookie', name: 'עומר',  emoji: '🙂', group: 'arms',  target: 48, reward: 400,  taunt: 'סתם ידיים, בוא נראה אותך.' },
  { id: 'r2', league: 'rookie', name: 'שירן',  emoji: '😎', group: 'core',  target: 55, reward: 550,  taunt: 'הקצב שלי מדויק. שלך?' },
  { id: 'r3', league: 'rookie', name: 'איתי',  emoji: '💪', group: 'chest', target: 60, reward: 700,  taunt: 'אני דוחף כבד. תעמוד בזה?' },
  { id: 'r4', league: 'rookie', name: 'נועה',  emoji: '⚡', group: 'legs',  target: 64, reward: 900,  taunt: 'רגליים זה הכל. בוא.' },
  // --- מתקדמים ---
  { id: 'r5', league: 'pro',    name: 'רון',    emoji: '🐺', group: 'arms',  target: 72, reward: 1800, taunt: 'עכשיו זה נהיה רציני.' },
  { id: 'r6', league: 'pro',    name: 'טל',     emoji: '🎯', group: 'core',  target: 76, reward: 2200, taunt: 'אני לא מפספס פעימה.' },
  { id: 'r7', league: 'pro',    name: 'מאיה',   emoji: '🔱', group: 'legs',  target: 79, reward: 2600, taunt: 'תראה לי עומק אמיתי.' },
  { id: 'r8', league: 'pro',    name: 'ג׳ורדי', emoji: '🧊', group: 'chest', target: 82, reward: 3200, taunt: 'קר לי מהניצחונות.' },
  // --- אלופים (תחנות האחוזה) ---
  { id: 'r9',  league: 'champ', name: 'ויקטור', emoji: '🦍', group: 'pullup',    target: 84, reward: 6000,  taunt: 'המוט הוא הבית שלי.' },
  { id: 'r10', league: 'champ', name: 'סאם',    emoji: '🥋', group: 'bag',       target: 87, reward: 7500,  taunt: 'הידיים שלי מהירות ממך.' },
  { id: 'r11', league: 'champ', name: 'דניס',   emoji: '🏃', group: 'treadmill', target: 89, reward: 9000,  taunt: 'אני לא עוצר. אף פעם.' },
  { id: 'r12', league: 'champ', name: 'לוקה',   emoji: '🌊', group: 'swim',      target: 92, reward: 14000, taunt: 'במים אני שולט.' },
];

// ---------- מצב ----------
export function rivalState() {
  if (!state.rivals) state.rivals = { beaten: [], active: null };
  if (!state.rivals.beaten) state.rivals.beaten = [];
  return state.rivals;
}

export function isBeaten(id) { return rivalState().beaten.includes(id); }

export function leagueUnlocked(league) {
  const l = LEAGUES.find(x => x.id === league);
  if (!l) return false;
  return state.stats.sets >= l.unlockSets;
}

export function rivalById(id) { return RIVALS.find(r => r.id === id) || null; }

export function activeRival() {
  const rs = rivalState();
  return rs.active ? rivalById(rs.active) : null;
}

export function challengeRival(id) {
  const r = rivalById(id);
  if (!r || isBeaten(id) || !leagueUnlocked(r.league)) return false;
  rivalState().active = id;
  save();
  return true;
}

export function cancelChallenge() {
  rivalState().active = null;
  save();
}

// נקרא בסוף סט. מחזיר null אם לא הייתה תחרות פעילה בתחנה הזאת.
export function resolveChallenge(group, score) {
  const r = activeRival();
  if (!r || r.group !== group) return null;
  rivalState().active = null;
  const won = score >= r.target;
  if (won && !isBeaten(r.id)) {
    rivalState().beaten.push(r.id);
    state.money += r.reward;
    state.stats.moneyEarned += r.reward;
  }
  save();
  return { rival: r, won, score, reward: won ? r.reward : 0 };
}

export function stationMeta(group) {
  return STATIONS[group] || NEW_STATIONS[group];
}

export function leagueProgress(leagueId) {
  const all = RIVALS.filter(r => r.league === leagueId);
  const done = all.filter(r => isBeaten(r.id));
  return { total: all.length, done: done.length };
}
