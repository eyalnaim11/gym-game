// ===== כל המספרים והטקסטים של המשחק במקום אחד =====

export const MUSCLES = ['arms', 'chest', 'legs', 'core'];

export const MUSCLE_NAMES = {
  arms: 'ידיים', chest: 'חזה', legs: 'רגליים', core: 'בטן',
};

// תחנות אימון — אחת לכל קבוצת שרירים
export const STATIONS = {
  arms:  { name: 'משקולות יד',   exercise: 'כפיפות מרפק', icon: '🏋️' },
  chest: { name: 'מכונת חזה',    exercise: 'לחיצת חזה',   icon: '💥' },
  legs:  { name: 'עמדת סקוואט',  exercise: 'סקוואט',      icon: '🦵' },
  core:  { name: 'מזרן בטן',     exercise: 'כפיפות בטן',  icon: '🔥' },
};

// שמות שדרוגי ציוד לכל תחנה (רמה 1 ← 3)
export const EQUIPMENT_LEVELS = {
  arms:  ['משקולות חלודות', 'משקולות ברזל', 'סט כרום מקצועי'],
  chest: ['ספסל רעוע', 'מכונת חזה חשמלית', 'מכונת חזה פרימיום'],
  legs:  ['מוט סקוואט ישן', 'כלוב סקוואט', 'כלוב תחרותי מקצועי'],
  core:  ['מזרן קרוע', 'מזרן ספוג + משקולת', 'עמדת בטן מקצועית'],
};

// כסף לחזרה אחת = REP_MONEY[רמת ציוד] * מכפיל בית * (2x על מושלם)
export const REP_MONEY = [0, 5, 12, 26];
// מספר החזרות בסט נקבע היום לכל מיני-משחק בנפרד (src/minigames/), לא כאן
export const ENERGY_PER_SET = 12;
export const XP_PER_REP = [0, 2, 3, 4];      // לפי רמת ציוד
export const XP_PERFECT_BONUS = 2;

// עלות שדרוג ציוד לרמה 2 ו-3
export const EQUIPMENT_COSTS = [0, 0, 350, 1400];
// רמת ציוד מקסימלית לפי שלב בית (בדירה מוזנחת אין מקום לציוד פרימיום)
export const MAX_EQ_BY_HOUSE = [2, 3, 3, 3, 3];
// עלות שדרוג ציוד לתחנות אחוזת החלומות (יקרות יותר מהתחנות הרגילות)
export const NEW_EQUIPMENT_COSTS = [0, 0, 2500, 9000];

// ===== תחנות אחוזת החלומות — מפתח-תחנה עצמאי עם מיפוי שרירים מרובה (שלב ה) =====
// כל תחנה כאן ממופה למספר קבוצות שריר (מפתחות state.muscles הקיימים: arms/chest/legs/core)
// עם משקל יחסי (סכום=1). שכר/XP גבוהים יותר מהתחנות הרגילות — אלה תרגילי האחוזה.
export const NEW_STATIONS = {
  pullup:    { name: 'מתח',          exercise: 'מתח',            icon: '🧗', muscles: { arms: 1 },                                   payMult: 1.9, xpMult: 1.6 },
  bag:       { name: 'שק אגרוף',     exercise: 'אגרוף בשק',      icon: '🥊', muscles: { arms: 0.6, core: 0.4 },                      payMult: 1.8, xpMult: 1.5 },
  treadmill: { name: 'הליכון',       exercise: 'ריצה בהליכון',   icon: '🏃', muscles: { legs: 1 },                                   payMult: 1.8, xpMult: 1.5 },
  swim:      { name: 'אימון שחייה',  exercise: 'שחיית חתירה',    icon: '🏊', muscles: { arms: 0.3, chest: 0.2, legs: 0.3, core: 0.2 }, payMult: 2.1, xpMult: 1.8 },
};
// שמות שדרוגי ציוד לכל תחנה חדשה (רמה 1 ← 3), באותה מוסכמה כמו EQUIPMENT_LEVELS
export const NEW_EQUIPMENT_LEVELS = {
  pullup:    ['מוט מתח חלוד', 'מתקן מתח מקצועי', 'מתקן מתח כרום + ניאון'],
  bag:       ['שק אגרוף בלוי', 'שק אגרוף כבד', 'שק אגרוף תחרותי'],
  treadmill: ['הליכון ישן', 'הליכון חשמלי', 'הליכון פרימיום זוהר'],
  swim:      ['בריכת אימון בסיסית', 'בריכת אימון משודרגת', 'בריכת אימון אולימפית'],
};

// ===== קבועי כיול גיאומטריים משותפים (equipment.js בונה לפיהם, player.js מיישר תנוחות לפיהם) =====
export const PULLUP_BAR_HEIGHT = 2.35;        // גובה המוט מהרצפה
export const PULLUP_POST_HALF_WIDTH = 0.55;   // מרווח בין העמודים (חצי-רוחב)
export const BAG_HANG_HEIGHT = 2.05;          // גובה נקודת התלייה של השק (תחתית השרשרת)
export const BAG_CENTER_HEIGHT = 1.25;        // גובה מרכז השק (בערך גובה חזה)
export const TREADMILL_BELT_HEIGHT = 0.14;    // גובה משטח ההליכון מעל הרצפה

export const MUSCLE_MAX_LEVEL = 50;
export function xpForLevel(lv) { return Math.round(10 * lv * lv); }
export function levelFromXp(xp) {
  return Math.min(MUSCLE_MAX_LEVEL, Math.floor(Math.sqrt(xp / 10)));
}

// ===== בתים =====
export const HOUSES = [
  {
    name: 'דירה מוזנחת', cost: 0, incomeMult: 1,
    desc: 'קירות מתקלפים, מזרן על הרצפה, וחדר כושר שהוא בעצם פינה עצובה.',
    icon: '🏚️',
  },
  {
    name: 'בית שכונתי', cost: 2500, incomeMult: 1.6,
    desc: 'בית אמיתי! רצפת למינציה, ספה, ופינת כושר מסודרת.',
    icon: '🏠',
  },
  {
    name: 'בית מעוצב', cost: 12000, incomeMult: 2.6,
    desc: 'פרקט אדרה, תאורה חמה, וחדר כושר ביתי שנראה כמו מהאינסטגרם.',
    icon: '🏡',
  },
  {
    name: 'וילת יוקרה', cost: 48000, incomeMult: 4,
    desc: 'שיש, נברשות, קיר מראות — חדר הכושר הפרטי שכולם חולמים עליו.',
    icon: '🏰',
  },
  {
    name: 'אחוזת חלומות', cost: 150000, incomeMult: 6,
    desc: 'אחוזה ענקית עם חדר כושר נפרד, בריכה פרטית ענקית וכל הציוד המקצועי שיש. פסגת ההצלחה שלך.',
    icon: '🏝️',
  },
];

export const ENERGY_MAX_BY_HOUSE = [100, 115, 130, 150, 175];

// ===== מטבח =====
export const FOODS = [
  { id: 'shake', name: 'שייק חלבון', icon: '🥤', cost: 25, energy: 40,
    desc: 'הקלאסיקה. +40 אנרגיה' },
  { id: 'meal',  name: 'ארוחת עוף ואורז', icon: '🍗', cost: 60, energy: 999,
    desc: 'ארוחה של אלופים. אנרגיה מלאה!' },
];

// ===== בגדים — נפתחים לפי סך רמות השרירים (הלבוש משתפר עם ההתקדמות) =====
export const OUTFITS = [
  { id: 0, name: 'בגדי בית',      icon: '👕', cost: 0,    req: 0,   tint: 0xffffff },
  { id: 1, name: 'סט אימון שחור', icon: '🖤', cost: 300,  req: 8,   tint: 0x33363e },
  { id: 2, name: 'סט ספורט אדום', icon: '❤️', cost: 900,  req: 25,  tint: 0xd94a38 },
  { id: 3, name: 'סט פרו תכלת',   icon: '💙', cost: 2200, req: 60,  tint: 0x5da8e8 },
  { id: 4, name: 'סט אלוף — זהב', icon: '👑', cost: 6000, req: 110, tint: 0xe8b64a, shiny: true },
];
// סך כל רמות השרירים (לפתיחת בגדים)
export function totalLevel(muscleLevelFn, muscles) {
  return muscles.reduce((sum, m) => sum + muscleLevelFn(m), 0);
}

// ===== משימות (שרשרת מודרכת) =====
export const MISSIONS = [
  { id: 'm1',  text: 'עשה סט ראשון של כפיפות מרפק במשקולות', type: 'sets_arms', goal: 1, reward: 60 },
  { id: 'm2',  text: 'השלם 3 סטים בכל מכשיר שתרצה', type: 'sets_any', goal: 3, reward: 100 },
  { id: 'm3',  text: 'פגע ב-5 חזרות מושלמות (אזור ירוק)', type: 'perfects', goal: 5, reward: 120 },
  { id: 'm4',  text: 'קנה שייק חלבון במטבח', type: 'buy_food', goal: 1, reward: 80 },
  { id: 'm5',  text: 'אמן כל קבוצת שרירים לפחות פעם אחת', type: 'all_groups', goal: 4, reward: 200 },
  { id: 'm6',  text: 'הגע לרמה 5 בשריר כלשהו', type: 'muscle_level', goal: 5, reward: 250 },
  { id: 'm7',  text: 'שדרג מכשיר ראשון לרמה 2', type: 'upgrades', goal: 1, reward: 300 },
  { id: 'm8',  text: 'צבור 2,500₪ וקנה את הבית השכונתי', type: 'house', goal: 1, reward: 500 },
  { id: 'm9',  text: 'עשה 10 סטים בבית החדש', type: 'sets_any', goal: 10, reward: 400 },
  { id: 'm10', text: 'שדרג 4 מכשירים לרמה 2', type: 'upgrades', goal: 4, reward: 600 },
  { id: 'm11', text: 'הגע לרמה 12 בשריר כלשהו', type: 'muscle_level', goal: 12, reward: 700 },
  { id: 'm12', text: 'קנה סט בגדים חדש בארון', type: 'buy_outfit', goal: 1, reward: 400 },
  { id: 'm13', text: 'פגע ב-40 חזרות מושלמות', type: 'perfects', goal: 40, reward: 900 },
  { id: 'm14', text: 'קנה את הבית המעוצב (12,000₪)', type: 'house', goal: 2, reward: 1500 },
  { id: 'm15', text: 'שדרג מכשיר לרמה 3 (מקצועי)', type: 'upgrades_max', goal: 1, reward: 1200 },
  { id: 'm16', text: 'הגע לרמה 20 בשריר כלשהו', type: 'muscle_level', goal: 20, reward: 1500 },
  { id: 'm17', text: 'שדרג את כל 4 המכשירים לרמה 3', type: 'upgrades_max', goal: 4, reward: 2500 },
  { id: 'm18', text: 'הגע לרמה 30 בכל קבוצות השרירים', type: 'all_level', goal: 30, reward: 4000 },
  { id: 'm19', text: 'קנה את וילת היוקרה (48,000₪)', type: 'house', goal: 3, reward: 5000 },
  { id: 'm20', text: 'הגע לרמה 50 (מקסימום!) בשריר כלשהו', type: 'muscle_level', goal: 50, reward: 10000 },
  // ===== המשך השרשרת — אחוזת החלומות (שלב ה) =====
  { id: 'm21', text: 'רוץ הקפה מלאה בשביל היער', type: 'trail_lap', goal: 1, reward: 800 },
  { id: 'm22', text: 'שחה בבריכה בפעם הראשונה', type: 'swim_enter', goal: 1, reward: 600 },
  { id: 'm23', text: 'צבור 40,000₪', type: 'money_total', goal: 40000, reward: 2000 },
  { id: 'm24', text: 'קנה את אחוזת החלומות (150,000₪)', type: 'house', goal: 4, reward: 8000 },
  { id: 'm25', text: 'עשה סט ראשון במתח', type: 'sets_pullup', goal: 1, reward: 1000 },
  { id: 'm26', text: 'עשה 5 סטים בשק האגרוף', type: 'sets_bag', goal: 5, reward: 1500 },
  { id: 'm27', text: 'רוץ 3 ק"מ מצטבר על ההליכון', type: 'treadmill_dist', goal: 3000, reward: 2000 },
  { id: 'm28', text: 'השלם 10 אימוני שחייה', type: 'sets_swim', goal: 10, reward: 2500 },
  { id: 'm29', text: 'הגע לרמה 40 בכל קבוצות השרירים', type: 'all_level', goal: 40, reward: 6000 },
  { id: 'm30', text: 'עשה 3,000 חזרות סה"כ', type: 'reps_total', goal: 3000, reward: 12000 },
];

// ===== הישגים (בונוסים צדדיים) =====
export const ACHIEVEMENTS = [
  { id: 'a_reps100',  text: '100 חזרות סה"כ', check: s => s.stats.reps >= 100, reward: 150 },
  { id: 'a_reps1000', text: '1,000 חזרות סה"כ', check: s => s.stats.reps >= 1000, reward: 1000 },
  { id: 'a_money10k', text: 'הרווחת 10,000₪ מצטבר', check: s => s.stats.moneyEarned >= 10000, reward: 500 },
  { id: 'a_combo8',   text: 'סט מושלם — 8/8 ירוקים', check: s => s.stats.bestCombo >= 8, reward: 300 },
  // ===== הישגי אחוזת החלומות (שלב ה) =====
  { id: 'a_trail1',   text: 'הקפה ראשונה בשביל היער', check: s => (s.stats.trailLaps || 0) >= 1, reward: 100 },
  { id: 'a_swim10',   text: '10 אימוני שחייה הושלמו', check: s => (s.stats.setsByGroup.swim || 0) >= 10, reward: 400 },
  { id: 'a_estateMax',text: 'רמה 3 בכל תחנות האחוזה', check: s => ['pullup', 'bag', 'treadmill', 'swim'].every(k => (s.equipment[k] || 0) >= 3), reward: 800 },
  // ===== הישגי מדליות (גרסה 14) =====
  { id: 'a_gold1',    text: 'מדליית זהב ראשונה', check: s => ((s.medalCounts || [])[3] || 0) + ((s.medalCounts || [])[4] || 0) >= 1, reward: 300 },
  { id: 'a_plat1',    text: 'מדליית פלטינה ראשונה', check: s => ((s.medalCounts || [])[4] || 0) >= 1, reward: 1200 },
  { id: 'a_medals25', text: '25 מדליות סה"כ', check: s => (s.medalCounts || []).slice(1).reduce((a, b) => a + (b || 0), 0) >= 25, reward: 1500 },
  { id: 'a_score100', text: 'סט מושלם — ציון 100', check: s => Object.values(s.records || {}).some(r => r.bestScore >= 100), reward: 2500 },
];
