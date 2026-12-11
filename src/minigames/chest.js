// ===== חזה — "כוח מתפרץ" =====
// מחזיקים רווח כדי לטעון כוח, ומשחררים בדיוק בחלון היעד.
// טעינת יתר = המוט נופל (כישלון). שחרור מוקדם = דחיפה חלשה.
import { C, track, zone, fill, label, qualityColor } from './draw.js';

export default {
  id: 'chest',
  title: 'כוח מתפרץ',
  hint: 'החזק רווח כדי לטעון, שחרר בתוך החלון הצהוב',
  reps: 8,

  create(api) {
    const d = api.difficulty;
    let power = 0;
    let charging = false;
    let lo = 0, hi = 0;
    let flash = 0, flashColor = C.green;
    let overload = 0;      // אנימציית "המוט נפל"

    const width = () => 0.22 - d * 0.11;                 // חלון היעד מצטמצם עם הקושי
    const rate = () => 0.75 + d * 0.55 + api.repIndex * 0.03; // מהירות הטעינה

    function newTarget() {
      const wdt = width();
      lo = 0.42 + Math.random() * (0.96 - wdt - 0.42);
      hi = lo + wdt;
    }
    newTarget();

    function release() {
      if (!charging) return;
      charging = false;
      if (power < lo) {
        // דחיפה חלשה — נספרת כחזרה גרועה ולא ככישלון מלא, אם הגיעה לפחות לחצי הדרך
        const q = power / lo * 0.35;
        flash = 1; flashColor = C.red;
        if (q > 0.12) api.rep(q); else api.miss();
      } else {
        const center = (lo + hi) / 2;
        const q = Math.max(0.35, 1 - Math.abs(power - center) / ((hi - lo) / 2));
        flash = 1; flashColor = qualityColor(q);
        api.rep(q);
      }
      power = 0;
      newTarget();
    }

    return {
      update(dt) {
        if (charging) {
          power += rate() * dt;
          if (power >= 1.03) {   // טעינת יתר — המוט נפל
            charging = false;
            power = 0;
            overload = 1;
            flash = 1; flashColor = C.red;
            api.miss('המוט נפל!');
            newTarget();
          }
        }
        if (flash > 0) flash = Math.max(0, flash - dt * 3);
        if (overload > 0) overload = Math.max(0, overload - dt * 1.6);
      },

      key(code, down) {
        if (code !== 'Space') return;
        if (down) { if (!charging) { charging = true; } }
        else release();
      },

      // ביטול החזקה בלי ציון (השהיה באמצע טעינה)
      cancel() { charging = false; power = 0; },

      debug: () => ({ power, charging, lo, hi }),

      draw(ctx, w, h) {
        const x = 24, y = h / 2 - 17, tw = w - 48, th = 34;
        track(ctx, x, y, tw, th);
        zone(ctx, x, y, tw, th, lo, hi, 'rgba(255,215,106,.4)');
        zone(ctx, x, y, tw, th, 0.97, 1, 'rgba(255,122,107,.5)');  // אזור טעינת היתר
        fill(ctx, x, y, tw, th, Math.min(1, power), flash > 0 ? flashColor : (charging ? C.gold2 : C.blue));
        label(ctx, overload > 0 ? 'טעינת יתר!' : (charging ? 'טוען...' : 'החזק רווח'),
          x + tw / 2, y - 16, { size: 14, align: 'center', color: overload > 0 ? C.red : C.text, weight: 800 });
        label(ctx, Math.round(power * 100) + '%', x + tw - 4, y + th + 16, { size: 12, align: 'right' });
      },
    };
  },
};
