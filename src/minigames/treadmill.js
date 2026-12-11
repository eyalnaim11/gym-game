// ===== הליכון — "קצב ריצה" =====
// A ו-D לסירוגין. כל צעד נכון מעלה את הקצב, והקצב דועך כל הזמן.
// המטרה: להישאר בתוך אזור הדופק שזז ומשתנה. אותו מקש פעמיים = מעידה.
import { C, track, zone, fill, label, cursor, qualityColor } from './draw.js';

export default {
  id: 'treadmill',
  title: 'קצב ריצה',
  hint: 'A ו-D לסירוגין — שמור על הקצב בתוך אזור הדופק',
  reps: 8,

  create(api) {
    const d = api.difficulty;
    let pace = 0.3;
    let lastKey = null;
    let steps = 0;
    let inZoneTime = 0, sampleTime = 0, zoneScore = 0;
    let zoneCenter = 0.6, zoneDrift = 0.11;
    let driftT = Math.random() * 10;
    let flash = 0, flashColor = C.green;

    const band = () => 0.20 - d * 0.085;
    const decay = () => 0.28 + d * 0.16;
    const stepGain = () => 0.075;
    const STEPS_PER_REP = 6;

    return {
      update(dt) {
        pace = Math.max(0, pace - decay() * dt);
        // אזור הדופק נודד לאט — צריך להתאים את הקצב כל הזמן
        driftT += dt * (0.35 + d * 0.35);
        zoneCenter = 0.58 + Math.sin(driftT) * zoneDrift + Math.sin(driftT * 0.53) * 0.06;

        const b = band();
        sampleTime += dt;
        if (Math.abs(pace - zoneCenter) <= b / 2) inZoneTime += dt;

        if (flash > 0) flash = Math.max(0, flash - dt * 3);
      },

      key(code, down) {
        if (!down) return;
        const isStep = code === 'KeyA' || code === 'KeyD';
        if (!isStep) return;
        if (code === lastKey) {           // אותו מקש פעמיים — מעידה
          pace = Math.max(0, pace - 0.16);
          lastKey = null;
          flash = 1; flashColor = C.red;
          api.miss('מעידה — לסירוגין!');
          return;
        }
        lastKey = code;
        pace = Math.min(1, pace + stepGain());
        steps++;
        api.sfx.tick();
        if (steps >= STEPS_PER_REP) {
          steps = 0;
          // איכות = כמה מהזמן היינו בתוך אזור הדופק מאז החזרה הקודמת
          const q = sampleTime > 0 ? Math.max(0, Math.min(1, inZoneTime / sampleTime)) : 0;
          inZoneTime = 0; sampleTime = 0;
          if (q < 0.18) { flash = 1; flashColor = C.red; api.miss('מחוץ לאזור הדופק'); }
          else { flash = 1; flashColor = qualityColor(q); api.rep(q); }
        }
      },

      debug: () => ({ pace, zoneCenter, band: band(), steps, lastKey }),

      draw(ctx, w, h) {
        const x = 24, y = h / 2 - 15, tw = w - 48, th = 30;
        const b = band();
        track(ctx, x, y, tw, th);
        zone(ctx, x, y, tw, th, Math.max(0, zoneCenter - b / 2), Math.min(1, zoneCenter + b / 2), 'rgba(89,217,140,.38)');
        fill(ctx, x, y, tw, th, pace, flash > 0 ? flashColor : C.blue);
        cursor(ctx, x + pace * tw, y - 6, th + 12, C.text, 3);
        label(ctx, 'קצב', x + 6, y + th + 16, { size: 12, align: 'left' });
        label(ctx, `צעד ${steps}/6`, x + tw - 4, y + th + 16, { size: 12, align: 'right' });
        const next = lastKey === 'KeyA' ? 'D' : (lastKey === 'KeyD' ? 'A' : 'A או D');
        label(ctx, 'עכשיו: ' + next, x + tw / 2, y - 16, { size: 14, align: 'center', color: C.text, weight: 800 });
      },
    };
  },
};
