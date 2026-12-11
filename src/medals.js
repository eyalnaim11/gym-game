// ===== מדליות, שיאים ובונוס איכות =====
// כל סט מקבל ציון 0-100 (ממוצע איכות החזרות). הציון קובע מדליה,
// והמדליה נותנת בונוס כסף בסוף הסט — כך שמשחק טוב משתלם באמת.

export const MEDALS = [
  { id: 'none',     name: 'ללא מדליה', icon: '—',  min: 0,  bonus: 0    },
  { id: 'bronze',   name: 'ברונזה',    icon: '🥉', min: 45, bonus: 0.10 },
  { id: 'silver',   name: 'כסף',       icon: '🥈', min: 65, bonus: 0.25 },
  { id: 'gold',     name: 'זהב',       icon: '🥇', min: 82, bonus: 0.50 },
  { id: 'platinum', name: 'פלטינה',    icon: '💎', min: 94, bonus: 1.00 },
];

export function medalForScore(score) {
  let best = MEDALS[0];
  for (const m of MEDALS) if (score >= m.min) best = m;
  return best;
}

export function medalIndex(score) {
  return MEDALS.indexOf(medalForScore(score));
}

// ---------- שיאים אישיים ----------
// state.records[group] = { bestScore, bestMedal, bestEarned, sets }
export function ensureRecords(state) {
  if (!state.records) state.records = {};
  return state.records;
}

export function recordFor(state, group) {
  const r = ensureRecords(state);
  if (!r[group]) r[group] = { bestScore: 0, bestMedal: 0, bestEarned: 0, sets: 0 };
  return r[group];
}

// מעדכן שיא ומחזיר מה נשבר (לצורך הודעה למשתמש)
export function submitScore(state, group, score, earned) {
  const rec = recordFor(state, group);
  rec.sets++;
  const newScore = score > rec.bestScore;
  const mi = medalIndex(score);
  const newMedal = mi > rec.bestMedal;
  if (newScore) rec.bestScore = score;
  if (newMedal) rec.bestMedal = mi;
  if (earned > rec.bestEarned) rec.bestEarned = earned;
  // ספירת מדליות כוללת — לאתגרים ולהישגים
  if (!state.medalCounts) state.medalCounts = [0, 0, 0, 0, 0];
  state.medalCounts[mi] = (state.medalCounts[mi] || 0) + 1;
  return { newScore, newMedal, medal: MEDALS[mi] };
}

export function totalMedals(state, minIndex = 1) {
  const c = state.medalCounts || [];
  let n = 0;
  for (let i = minIndex; i < c.length; i++) n += c[i] || 0;
  return n;
}
