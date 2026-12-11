// ===== מסך התחרויות (נפתח מהמחשב) =====
import { state } from './state.js';
import { LEAGUES, RIVALS, isBeaten, leagueUnlocked, challengeRival,
         activeRival, cancelChallenge, stationMeta, leagueProgress } from './rivals.js';
import { recordFor } from './medals.js';
import { openModal, closeModal, toast, ltr } from './ui.js';
import { sfx } from './audio.js';

const $ = id => document.getElementById(id);
const num = n => Math.round(n || 0).toLocaleString('he-IL');

export function openRivals() {
  const act = activeRival();
  let html = `<h2>🏆 לוח התחרויות</h2>
    <div class="sub">בוחרים יריב, הולכים למכשיר שלו ועושים סט. הציון שלך מול הציון שלו — הגבוה מנצח.</div>`;

  if (act) {
    const meta = stationMeta(act.group);
    html += `<div class="active-chal">
      <div class="ac-emoji">${act.emoji}</div>
      <div class="ac-info">
        <div class="ac-name">התחרות מול ${act.name} פעילה</div>
        <div class="ac-desc">לך ל${meta.name} ${meta.icon} ועשה סט. צריך ציון ${act.target} ומעלה.</div>
      </div>
      <button id="chal-cancel">ביטול</button>
    </div>`;
  }

  for (const lg of LEAGUES) {
    const unlocked = leagueUnlocked(lg.id);
    const prog = leagueProgress(lg.id);
    html += `<h3 class="sec" style="color:${lg.color}">${lg.icon} ${lg.name}
      <span style="color:#8b98ae;font-weight:600;font-size:13px">${ltr(`${prog.done}/${prog.total}`)}</span></h3>`;
    if (!unlocked) {
      html += `<div class="locked-note">🔒 נפתחת אחרי ${lg.unlockSets} סטים. יש לך ${num(state.stats.sets)}.</div>`;
      continue;
    }
    html += `<div class="rival-list">`;
    for (const r of RIVALS.filter(x => x.league === lg.id)) {
      const beaten = isBeaten(r.id);
      const meta = stationMeta(r.group);
      const rec = recordFor(state, r.group);
      const isActive = act && act.id === r.id;
      html += `<div class="rival-row${beaten ? ' beaten' : ''}">
        <span class="rv-emoji">${r.emoji}</span>
        <div class="rv-mid">
          <div class="rv-name">${r.name} <span class="rv-station">${meta.icon} ${meta.name}</span></div>
          <div class="rv-taunt">${beaten ? 'ניצחת אותו' : r.taunt}</div>
        </div>
        <div class="rv-target"><b>${r.target}</b><span>ציון יעד</span></div>
        <div class="rv-best"><b>${rec.bestScore || '—'}</b><span>השיא שלך</span></div>
        <button id="rv-${r.id}" ${beaten || isActive ? 'disabled' : ''} class="${beaten ? 'owned' : ''}">
          ${beaten ? '✓ נוצח' : (isActive ? 'פעיל' : `${num(r.reward)}₪`)}
        </button>
      </div>`;
    }
    html += `</div>`;
  }

  openModal(html);

  if (act) $('chal-cancel').addEventListener('click', () => { cancelChallenge(); sfx.ui(); openRivals(); });
  for (const r of RIVALS) {
    const btn = $('rv-' + r.id);
    if (btn && !btn.disabled) btn.addEventListener('click', () => {
      if (!challengeRival(r.id)) return;
      sfx.buy();
      const meta = stationMeta(r.group);
      toast(`${r.emoji} התחרות מול ${r.name} התחילה — לך ל${meta.name}!`, 'gold');
      closeModal();
    });
  }
}

// ---------- תוצאת תחרות ----------
export function showChallengeResult(res) {
  const { rival, won, score } = res;
  if (won) {
    sfx.house();
    toast(`🏆 ניצחת את ${rival.name}! ${ltr(String(score))} מול ${ltr(String(rival.target))} — +${num(rival.reward)}₪`, 'gold');
  } else {
    sfx.denied();
    toast(`${rival.emoji} ${rival.name} ניצח הפעם: ${ltr(String(score))} מול ${ltr(String(rival.target))}. נסה שוב!`);
  }
}
