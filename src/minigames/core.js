// ===== בטן — "מטרונום" =====
// פעימה קבועה. לוחצים רווח בדיוק על הפעימה. הדיוק נמדד במילישניות.
// ברמות גבוהות הפעימה החזותית נחלשת — צריך להרגיש את הקצב, לא רק לראות אותו.
import { C, ring, label, qualityColor, roundRect } from './draw.js';

export default {
  id: 'core',
  title: 'מטרונום',
  hint: 'לחץ רווח בדיוק על הפעימה',
  reps: 10,

  create(api) {
    const d = api.difficulty;
    let bpm = 76 + d * 44 + api.repIndex * 1.5;
    let period = 60 / bpm;
    let t = 0;                 // זמן מאז הפעימה האחרונה
    let beats = 0;
    let lastErrMs = null;
    let flash = 0, flashColor = C.green;
    let pressedThisBeat = false;

    // חלון ההצלחה בשניות — מצטמצם עם הקושי (מ-±180 מ"ש ל-±85 מ"ש)
    const windowSec = () => 0.18 - d * 0.095;

    return {
      update(dt) {
        t += dt;
        if (t >= period) {
          t -= period;
          beats++;
          // לא נלחץ כלום סביב הפעימה שחלפה — פספוס
          if (!pressedThisBeat && beats > 1) api.miss();
          pressedThisBeat = false;
          api.sfx.metronome(beats % 4 === 0);
          // הקצב מואץ מעט כל 4 פעימות — לא נותן להירדם
          bpm += 0.8;
          period = 60 / bpm;
        }
        if (flash > 0) flash = Math.max(0, flash - dt * 3);
      },

      key(code, down) {
        if (!down || code !== 'Space') return;
        // המרחק לפעימה הקרובה (הקודמת או הבאה)
        const err = Math.min(t, period - t);
        const q = 1 - Math.min(1, err / windowSec());
        lastErrMs = Math.round(err * 1000);
        if (q <= 0) {
          flash = 1; flashColor = C.red;
          pressedThisBeat = true;
          api.miss();
          return;
        }
        flash = 1; flashColor = qualityColor(q);
        pressedThisBeat = true;
        api.rep(q);
      },

      debug: () => ({ t, period, bpm, beats, windowSec: windowSec() }),

      draw(ctx, w, h) {
        const cx = w / 2, cy = h / 2;
        // דופק העיגול: מתכווץ לקראת הפעימה. בקושי גבוה הזוהר החזותי נחלש
        const phase = t / period;
        const visual = Math.max(0.15, 1 - d * 0.55);
        const pulse = 1 + Math.cos(phase * Math.PI * 2) * 0.16 * visual;
        ring(ctx, cx, cy, 26 * pulse, 1 - phase, flash > 0 ? flashColor : C.gold, 6);
        label(ctx, String(Math.round(bpm)), cx, cy - 5, { size: 17, align: 'center', color: C.text, weight: 900 });
        label(ctx, 'BPM', cx, cy + 11, { size: 10, align: 'center' });

        // ארבע נקודות תיבה — מראות איפה אנחנו במחזור
        for (let i = 0; i < 4; i++) {
          const on = (beats % 4) === i;
          ctx.fillStyle = on ? C.gold : 'rgba(255,255,255,.16)';
          roundRect(ctx, cx - 30 + i * 20, cy + 34, 10, 4, 2);
          ctx.fill();
        }
        if (lastErrMs !== null) {
          label(ctx, lastErrMs + ' מ"ש', cx, cy - 42,
            { size: 13, align: 'center', color: lastErrMs < 60 ? C.green : C.dim, weight: 800 });
        }
      },
    };
  },
};
