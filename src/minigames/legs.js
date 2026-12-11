// ===== רגליים — "עומק ודחיפה" =====
// שני חלקים לכל חזרה:
// 1. מחזיקים רווח כדי לרדת. משחררים בתוך אזור העומק הנכון (עמוק מדי = פציעה).
// 2. בדרך למעלה עוברים בנקודת הדחיפה — לוחצים רווח בדיוק שם כדי לסיים את החזרה.
import { C, track, zone, fill, label, cursor, qualityColor } from './draw.js';

export default {
  id: 'legs',
  title: 'עומק ודחיפה',
  hint: 'החזק כדי לרדת, שחרר בירוק, ולחץ שוב בנקודת הדחיפה',
  reps: 8,

  create(api) {
    const d = api.difficulty;
    let depth = 0;
    let stage = 'down';       // down = יורדים, up = עולים ומחכים ללחיצת הדחיפה
    let holding = false;
    let depthQuality = 0;
    let flash = 0, flashColor = C.green;
    let drivePoint = 0.5;

    const band = 0.20 - d * 0.09;
    const lo = 0.55, hi = 0.55 + band;                  // אזור העומק הנכון
    const DANGER = 0.86;                                 // מכאן והלאה — פציעה
    const descend = () => 0.5 + d * 0.35;                // הירידה מאיצה ככל שיורדים
    const rise = () => 0.62 + d * 0.3;

    function fail(msg) {
      flash = 1; flashColor = C.red;
      stage = 'down'; holding = false; depth = 0; depthQuality = 0;
      api.miss(msg);
    }

    return {
      update(dt) {
        if (stage === 'down') {
          if (holding) {
            depth += descend() * (1 + depth * 0.9) * dt;   // ככל שעמוק יותר — קשה יותר לעצור
            if (depth >= DANGER) fail('ירדת עמוק מדי!');
          } else if (depth > 0) {
            depth = Math.max(0, depth - rise() * dt);      // שוחרר לפני האזור — חוזר למעלה
          }
        } else {
          depth -= rise() * dt;
          if (depth <= 0) { depth = 0; fail('פספסת את הדחיפה'); }
        }
        if (flash > 0) flash = Math.max(0, flash - dt * 3);
      },

      key(code, down) {
        if (code !== 'Space') return;
        if (stage === 'down') {
          if (down) { holding = true; return; }
          holding = false;
          if (depth < lo) return;              // שוחרר מוקדם — פשוט חוזר למעלה, בלי עונש
          const center = (lo + hi) / 2;
          depthQuality = Math.max(0.3, 1 - Math.abs(depth - center) / ((hi - lo) / 2));
          drivePoint = 0.18 + Math.random() * 0.22;   // נקודת הדחיפה בדרך למעלה
          stage = 'up';
          flash = 1; flashColor = qualityColor(depthQuality);
          api.sfx.tick();
        } else if (down) {
          const err = Math.abs(depth - drivePoint) / (0.13 - d * 0.05);
          const q = 1 - Math.min(1, err);
          if (q <= 0) { fail('פספסת את הדחיפה'); return; }
          flash = 1; flashColor = qualityColor(q);
          stage = 'down'; depth = 0; holding = false;
          api.rep((depthQuality + q) / 2);
        }
      },

      // ביטול החזקה בלי ציון (השהיה באמצע ירידה)
      cancel() { holding = false; stage = 'down'; depth = 0; depthQuality = 0; },

      debug: () => ({ depth, stage, holding, lo, hi, DANGER, drivePoint }),

      draw(ctx, w, h) {
        const x = 24, y = h / 2 - 17, tw = w - 48, th = 34;
        track(ctx, x, y, tw, th);
        zone(ctx, x, y, tw, th, lo, hi, stage === 'down' ? 'rgba(89,217,140,.42)' : 'rgba(89,217,140,.1)');
        zone(ctx, x, y, tw, th, DANGER, 1, 'rgba(255,122,107,.45)');
        fill(ctx, x, y, tw, th, depth, flash > 0 ? flashColor : C.purple);
        if (stage === 'up') cursor(ctx, x + drivePoint * tw, y - 5, th + 10, C.gold);
        label(ctx, stage === 'down' ? (holding ? 'יורד...' : 'החזק רווח כדי לרדת') : 'עכשיו — דחיפה!',
          x + tw / 2, y - 16, { size: 14, align: 'center', color: stage === 'up' ? C.gold : C.text, weight: 800 });
        label(ctx, 'עומק', x + 6, y + th + 16, { size: 12, align: 'left' });
      },
    };
  },
};
