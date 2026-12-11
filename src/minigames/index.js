// ===== מרשם המיני-משחקים: מפתח תחנה ← המשחק שלה =====
import arms from './arms.js';
import chest from './chest.js';
import legs from './legs.js';
import core from './core.js';
import pullup from './pullup.js';
import bag from './bag.js';
import treadmill from './treadmill.js';
import swim from './swim.js';

export const MINIGAMES = { arms, chest, legs, core, pullup, bag, treadmill, swim };

export function getMinigame(group) {
  return MINIGAMES[group] || arms;
}
