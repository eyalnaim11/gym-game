// ===== ממשק: HUD, חלונות קנייה, פופאפים, טוסטים =====
import { state, save, muscleLevel, resetSave } from './state.js';
import { MUSCLES, MUSCLE_NAMES, HOUSES, FOODS, OUTFITS, ENERGY_MAX_BY_HOUSE,
         EQUIPMENT_LEVELS, EQUIPMENT_COSTS, MAX_EQ_BY_HOUSE, STATIONS,
         NEW_STATIONS, NEW_EQUIPMENT_LEVELS, NEW_EQUIPMENT_COSTS, REP_MONEY,
         levelFromXp, xpForLevel } from './config.js';
import { sfx } from './audio.js';
import { currentMission, missionProgress, checkMissions } from './missions.js';
import { applyOutfit } from './player.js';
import { settings } from './settings.js';
import { dailyState, streakState, streakPercent, challengeText, challengeProgress } from './daily.js';

const $ = id => document.getElementById(id);

// עוטף מקטע מספרי בבידוד LTR. בלי זה "0 / 8" בתוך טקסט עברי מתהפך ונקרא "8 / 0".
// U+2066 = בידוד שמאל-לימין, U+2069 = סוף בידוד.
export const ltr = s => '⁦' + s + '⁩';

const callbacks = { onHouseBought: null, onEquipmentUpgraded: null, onModalClosed: null };
export function setUICallbacks(cb) { Object.assign(callbacks, cb); }

// ---------- HUD ----------
let displayMoney = null;
export function updateHUD() {
  if (displayMoney === null) displayMoney = state.money;
  $('energy-val').textContent = Math.floor(state.energy);
  $('energy-fill').style.width = (state.energy / ENERGY_MAX_BY_HOUSE[state.houseTier] * 100) + '%';
  for (const m of MUSCLES) {
    const lv = muscleLevel(m);
    $('lv-' + m).textContent = lv;
    const cur = state.muscles[m] - xpForLevel(lv);
    const need = xpForLevel(lv + 1) - xpForLevel(lv);
    $('fill-' + m).style.width = Math.min(100, cur / need * 100) + '%';
  }
  $('house-name').textContent = HOUSES[state.houseTier].name;
}

// אנימציית ספירה של הכסף
export function tickMoneyDisplay(dt) {
  if (displayMoney === null) return;
  const diff = state.money - displayMoney;
  if (Math.abs(diff) < 0.5) displayMoney = state.money;
  else displayMoney += diff * Math.min(1, dt * 6);
  $('money-val').textContent = Math.round(displayMoney).toLocaleString('he-IL');
}

export function updateMissionHUD() {
  const m = currentMission();
  if (!m) {
    $('mission-text').textContent = 'סיימת את כל המשימות! 👑';
    $('mission-progress').textContent = '';
    $('mission-reward').textContent = '';
    return;
  }
  const p = missionProgress();
  $('mission-text').textContent = m.text;
  $('mission-progress').textContent = ltr(`${p.cur} / ${p.goal}`);
  $('mission-reward').textContent = `פרס: ${m.reward.toLocaleString('he-IL')}₪`;
}

// ---------- אתגרי היום ----------
let dailySig = '';
export function updateDailyHUD() {
  const d = dailyState();
  const st = streakState();
  // בונים מחדש רק כשמשהו באמת השתנה — הפונקציה נקראת שלוש פעמים בשנייה
  const sig = d.dayIndex + '|' + st.days + '|' +
    d.challenges.map(c => c.type + challengeProgress(c).cur + (c.done ? '1' : '0')).join(',');
  if (sig === dailySig) return;
  dailySig = sig;
  $('daily-streak').textContent = st.days > 1 ? `🔥 רצף ${st.days} ימים  +${streakPercent()}%` : '';
  let html = '';
  for (const c of d.challenges) {
    const p = challengeProgress(c);
    html += `<div class="d-item${c.done ? ' done' : ''}">
      <span class="d-check">${c.done ? '✅' : '▫️'}</span>
      <div class="d-body">
        <div class="d-text">${challengeText(c)}</div>
        <div class="d-bar"><div style="width:${p.cur / p.goal * 100}%"></div></div>
      </div>
      <span class="d-num">${ltr(`${p.cur}/${p.goal}`)}</span>
    </div>`;
  }
  $('daily-list').innerHTML = html;
}

// ---------- פרומפט אינטראקציה ----------
export function showPrompt(text) {
  $('prompt-text').textContent = text;
  $('prompt').style.display = 'block';
}
export function hidePrompt() { $('prompt').style.display = 'none'; }

// ---------- פופאפ כסף ----------
export function moneyPopup(text, cls = '') {
  const p = document.createElement('div');
  p.className = 'pop ' + cls;
  p.textContent = text;
  p.style.left = (46 + Math.random() * 8) + '%';
  p.style.top = (36 + Math.random() * 10) + '%';
  $('popups').appendChild(p);
  setTimeout(() => p.remove(), 1050);
}

// ---------- טוסטים ----------
export function toast(text, cls = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + cls;
  t.textContent = text;
  $('toasts').appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .5s'; t.style.opacity = '0'; }, 2600);
  setTimeout(() => t.remove(), 3150);
}

// רעידת מסך קצרה — כיבוי דרך ההגדרות
export function shakeScreen(strength = 1) {
  if (!settings.screenShake) return;
  const c = $('game-canvas');
  c.style.setProperty('--shake', strength);
  c.classList.remove('shake'); void c.offsetWidth;
  c.classList.add('shake');
}

// התפרצות חלקיקים קצרה — נלווית לפגיעה מושלמת
const PARTICLE_COLORS = ['#ffd76a', '#59d98c', '#a6e86b', '#ffffff'];
export function burstParticles(n = 10) {
  const wrap = $('popups');
  for (let i = 0; i < n; i++) {
    const p = document.createElement('div');
    p.className = 'spark';
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
    const dist = 45 + Math.random() * 70;
    p.style.setProperty('--dx', Math.cos(a) * dist + 'px');
    p.style.setProperty('--dy', Math.sin(a) * dist - 20 + 'px');
    p.style.background = PARTICLE_COLORS[i % PARTICLE_COLORS.length];
    p.style.left = '50%';
    p.style.top = '44%';
    p.style.animationDelay = (Math.random() * 0.06) + 's';
    wrap.appendChild(p);
    setTimeout(() => p.remove(), 800);
  }
}

// הבזק ירוק קצר על פגיעה מושלמת
export function flashPerfect() {
  const el = $('perfect-flash');
  el.classList.remove('on'); void el.offsetWidth;
  el.classList.add('on');
}

export function showSetSummary(big, small) {
  const el = $('set-summary');
  el.querySelector('.big').textContent = big;
  el.querySelector('.small').textContent = small;
  el.classList.remove('show'); void el.offsetWidth;
  el.classList.add('show');
}

// ---------- חלונות ----------
export let modalOpen = false;
export function closeModal() {
  if (!modalOpen) return;
  $('modal-wrap').style.display = 'none';
  modalOpen = false;
  // מוחזרת נעילת העכבר — קודם המשתמש היה צריך ללחוץ שוב על המסך אחרי כל קנייה.
  // נקרא מתוך אירוע לחיצה/מקש (מחווה של המשתמש), ולכן הדפדפן מאשר את הנעילה.
  if (callbacks.onModalClosed) callbacks.onModalClosed();
}
export function openModal(html) {
  $('modal-content').innerHTML = html;
  $('modal-wrap').style.display = 'block';
  modalOpen = true;
  sfx.ui();
}
$('modal-close').addEventListener('click', closeModal);
$('modal-wrap').addEventListener('click', e => { if (e.target.id === 'modal-wrap') closeModal(); });

function shopItem({ icon, name, desc, btnText, btnId, disabled, owned }) {
  return `<div class="shop-item">
    <div class="ico">${icon}</div>
    <div class="info"><div class="name">${name}</div><div class="desc">${desc}</div></div>
    <button id="${btnId}" ${disabled ? 'disabled' : ''} class="${owned ? 'owned' : ''}">${btnText}</button>
  </div>`;
}

// --- מטבח ---
export function openKitchen() {
  const maxE = ENERGY_MAX_BY_HOUSE[state.houseTier];
  let html = `<h2>🍳 המטבח</h2><div class="sub">אוכל = אנרגיה = עוד אימונים. אנרגיה: ${Math.floor(state.energy)}/${maxE}</div>`;
  for (const f of FOODS) {
    html += shopItem({
      icon: f.icon, name: f.name, desc: f.desc,
      btnText: `${f.cost}₪`, btnId: 'buy-' + f.id,
      disabled: state.money < f.cost || state.energy >= maxE,
    });
  }
  openModal(html);
  for (const f of FOODS) {
    const btn = $('buy-' + f.id);
    if (btn) btn.addEventListener('click', () => {
      if (state.money < f.cost) return;
      state.money -= f.cost;
      state.energy = Math.min(maxE, state.energy + f.energy);
      state.stats.foodsBought++;
      sfx.buy();
      toast(`${f.icon} ${f.name} — טעים!`);
      save(); updateHUD(); checkMissions();
      openKitchen(); // רענון
    });
  }
}

// --- ארון בגדים — נפתחים לפי סך רמות השרירים ---
export function openWardrobe() {
  const total = MUSCLES.reduce((s, m) => s + muscleLevel(m), 0);
  let html = `<h2>👕 ארון הבגדים</h2><div class="sub">ככל שתתחזק — ייפתחו סטים משודרגים יותר. סך הרמות שלך: ${total}</div>`;
  for (const o of OUTFITS) {
    const owned = state.outfitsOwned.includes(o.id);
    const wearing = state.outfit === o.id;
    const locked = !owned && total < o.req;
    html += shopItem({
      icon: o.icon, name: o.name,
      desc: owned ? (wearing ? 'לבוש עכשיו' : 'בבעלותך')
        : (locked ? `🔒 נפתח בסך רמות ${o.req}` : 'סטייל חדש לאימונים'),
      btnText: wearing ? '✓ לבוש' : (owned ? 'לבש' : (locked ? '🔒' : `${o.cost.toLocaleString('he-IL')}₪`)),
      btnId: 'outfit-' + o.id,
      disabled: wearing || (!owned && (locked || state.money < o.cost)),
      owned,
    });
  }
  openModal(html);
  for (const o of OUTFITS) {
    const btn = $('outfit-' + o.id);
    if (btn) btn.addEventListener('click', () => {
      const owned = state.outfitsOwned.includes(o.id);
      if (!owned) {
        const total2 = MUSCLES.reduce((s, m) => s + muscleLevel(m), 0);
        if (state.money < o.cost || total2 < o.req) return;
        state.money -= o.cost;
        state.outfitsOwned.push(o.id);
        state.stats.outfitsBought++;
        sfx.buy();
        toast(`${o.icon} קנית ${o.name}!`);
      }
      state.outfit = o.id;
      applyOutfit();
      save(); updateHUD(); checkMissions();
      openWardrobe();
    });
  }
}

// --- מחשב: קניית בתים ---
export function openLaptop() {
  let html = `<h2>💻 המחשב</h2><div class="sub">נדל"ן ותחרויות. יש לך ${state.money.toLocaleString('he-IL')}₪</div>
    <button id="open-rivals" class="p-btn primary" style="width:100%;margin-bottom:18px">🏆 לוח התחרויות</button>
    <h3 class="sec">נדל"ן</h3>`;
  HOUSES.forEach((h, i) => {
    const owned = state.houseTier >= i;
    const isNext = i === state.houseTier + 1;
    html += shopItem({
      icon: h.icon, name: h.name,
      desc: h.desc + (i > 0 ? ` · הכנסה ×${h.incomeMult}` : ''),
      btnText: owned ? (i === state.houseTier ? '🏠 גר כאן' : '✓') : (isNext ? `${h.cost.toLocaleString('he-IL')}₪` : '🔒'),
      btnId: 'house-' + i,
      disabled: owned || !isNext || state.money < h.cost,
      owned,
    });
  });
  html += `<div style="margin-top:18px;text-align:center">
    <button id="reset-save" style="background:none;border:1px solid #43302e;color:#8a5b56;padding:8px 18px;border-radius:9px;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit">התחל משחק מחדש (מוחק הכל)</button>
  </div>`;
  openModal(html);
  // נטען דינמית כדי למנוע תלות מעגלית (rivals-screen מייבא openModal מכאן)
  $('open-rivals').addEventListener('click', async () => {
    const m = await import('./rivals-screen.js');
    m.openRivals();
  });
  HOUSES.forEach((h, i) => {
    const btn = $('house-' + i);
    if (btn && !btn.disabled) btn.addEventListener('click', () => {
      if (state.money < h.cost || i !== state.houseTier + 1) return;
      state.money -= h.cost;
      state.houseTier = i;
      sfx.house();
      save(); updateHUD(); checkMissions();
      closeModal();
      if (callbacks.onHouseBought) callbacks.onHouseBought(i);
    });
  });
  let resetArmed = false;
  $('reset-save').addEventListener('click', (e) => {
    if (!resetArmed) { resetArmed = true; e.target.textContent = 'בטוח? לחיצה נוספת תמחק את השמירה'; e.target.style.color = '#ff7a6b'; return; }
    resetSave();
  });
}

// --- שדרוג מכשיר (נפתח עם R ליד תחנה) ---
export function openUpgrade(group) {
  // תחנות אחוזה חדשות (מפתח-תחנה עצמאי) לא קיימות ב-STATIONS/EQUIPMENT_LEVELS הישנים — נופלים חזרה ל-NEW_STATIONS
  const isNewStation = !!NEW_STATIONS[group];
  const meta = STATIONS[group] || NEW_STATIONS[group];
  const levelsNames = EQUIPMENT_LEVELS[group] || NEW_EQUIPMENT_LEVELS[group];
  // תחנות האחוזה יקרות יותר לשדרוג — טבלת עלויות נפרדת
  const costs = isNewStation ? NEW_EQUIPMENT_COSTS : EQUIPMENT_COSTS;
  const cur = state.equipment[group];
  const maxByHouse = MAX_EQ_BY_HOUSE[state.houseTier];
  let html = `<h2>${meta.icon} ${meta.name}</h2><div class="sub">שדרוג = יותר כסף ויותר XP לכל חזרה</div>`;
  levelsNames.forEach((name, idx) => {
    const level = idx + 1;
    const owned = cur >= level;
    const isNext = level === cur + 1;
    const blockedByHouse = level > maxByHouse;
    // תחנות האחוזה משלמות יותר לחזרה (payMult) — מוצג בהתאם במקום המספרים הקבועים הישנים
    const payPerRep = Math.round(REP_MONEY[level] * (isNewStation ? (meta.payMult || 1) : 1));
    html += shopItem({
      icon: ['🔩', '⚙️', '✨'][idx],
      name: `רמה ${level}: ${name}`,
      desc: `${['בסיסי', 'רציני', 'מקצועי'][idx]} · ~${payPerRep}₪ לחזרה` +
        (blockedByHouse && !owned ? ' · 🔒 דורש בית גדול יותר' : ''),
      btnText: owned ? '✓' : (isNext && !blockedByHouse ? `${costs[level].toLocaleString('he-IL')}₪` : '🔒'),
      btnId: `eq-${group}-${level}`,
      disabled: owned || !isNext || blockedByHouse || state.money < costs[level],
      owned,
    });
  });
  openModal(html);
  levelsNames.forEach((_, idx) => {
    const level = idx + 1;
    const btn = $(`eq-${group}-${level}`);
    if (btn && !btn.disabled) btn.addEventListener('click', () => {
      const cost = costs[level];
      if (state.money < cost || level !== state.equipment[group] + 1) return;
      state.money -= cost;
      state.equipment[group] = level;
      state.stats.upgradesBought++;
      sfx.buy();
      toast(`⚙️ ${meta.name} שודרג לרמה ${level}!`, 'gold');
      save(); updateHUD(); checkMissions();
      closeModal();
      if (callbacks.onEquipmentUpgraded) callbacks.onEquipmentUpgraded(group, level);
    });
  });
}
