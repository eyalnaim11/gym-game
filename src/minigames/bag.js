// ===== שק אגרוף — "קומבו" =====
// רצף מכות מופיע על המסך וצריך להקליד אותו מהר ובלי טעויות.
// מקש שגוי שובר את הרצף. ככל שמתקדמים — רצפים ארוכים יותר וזמן קצר יותר.
import { C, track, fill, label, qualityColor, roundRect } from './draw.js';

const KEYS = [
  { code: 'ArrowLeft',  glyph: '◀', name: 'שמאל' },
  { code: 'ArrowRight', glyph: '▶', name: 'ימין' },
  { code: 'Space',      glyph: '●', name: 'ישר' },
];

export default {
  id: 'bag',
  title: 'קומבו',
  hint: 'הקלד את רצף המכות מהר — חצים ורווח',
  reps: 8,

  create(api) {
    const d = api.difficulty;
    let seq = [], idx = 0, timeLeft = 0, timeTotal = 1;
    let flash = 0, flashColor = C.green;
    let hitPulse = 0;

    const seqLen = () => 2 + Math.floor(d * 2.2 + api.repIndex * 0.18);
    const perKeyTime = () => 0.72 - d * 0.3;

    function newSequence() {
      const n = Math.min(5, seqLen());
      seq = [];
      for (let i = 0; i < n; i++) seq.push(KEYS[Math.floor(Math.random() * KEYS.length)]);
      idx = 0;
      timeTotal = timeLeft = n * perKeyTime();
    }
    newSequence();

    return {
      update(dt) {
        timeLeft -= dt;
        if (timeLeft <= 0) {
          flash = 1; flashColor = C.red;
          api.miss('נגמר הזמן');
          newSequence();
        }
        if (flash > 0) flash = Math.max(0, flash - dt * 3);
        if (hitPulse > 0) hitPulse = Math.max(0, hitPulse - dt * 6);
      },

      key(code, down) {
        if (!down) return;
        if (!KEYS.some(k => k.code === code)) return;
        if (code !== seq[idx].code) {
          flash = 1; flashColor = C.red;
          api.miss('מכה שגויה');
          newSequence();
          return;
        }
        idx++;
        hitPulse = 1;
        api.sfx.tick();
        if (idx >= seq.length) {
          const q = Math.max(0.3, Math.min(1, timeLeft / timeTotal + 0.25));
          flash = 1; flashColor = qualityColor(q);
          api.rep(q);
          newSequence();
        }
      },

      debug: () => ({ seq: seq.map(k => k.code), idx, timeLeft }),

      draw(ctx, w, h) {
        // רצף המכות
        const boxW = 46, gap = 10;
        const total = seq.length * boxW + (seq.length - 1) * gap;
        let x = (w - total) / 2;
        const y = h / 2 - 34;
        for (let i = 0; i < seq.length; i++) {
          const done = i < idx;
          const active = i === idx;
          const pulse = active && hitPulse > 0 ? 1 + hitPulse * 0.08 : 1;
          const bw = boxW * pulse, bh = 44 * pulse;
          const bx = x + (boxW - bw) / 2, by = y + (44 - bh) / 2;
          ctx.fillStyle = done ? 'rgba(89,217,140,.22)' : (active ? 'rgba(255,215,106,.18)' : 'rgba(255,255,255,.05)');
          roundRect(ctx, bx, by, bw, bh, 11); ctx.fill();
          ctx.strokeStyle = active ? C.gold : (done ? C.green : C.trackB);
          ctx.lineWidth = active ? 2 : 1;
          ctx.stroke();
          label(ctx, seq[i].glyph, bx + bw / 2, by + bh / 2,
            { size: 21, align: 'center', color: done ? C.green : (active ? C.gold : C.dim), weight: 900 });
          x += boxW + gap;
        }
        // מד הזמן
        const tx = 24, ty = h - 26, tw = w - 48;
        track(ctx, tx, ty, tw, 9);
        const frac = Math.max(0, timeLeft / timeTotal);
        fill(ctx, tx, ty, tw, 9, frac, flash > 0 ? flashColor : (frac < 0.3 ? C.red : C.gold));
        label(ctx, 'זמן', tx + tw - 2, ty - 10, { size: 11, align: 'right' });
      },
    };
  },
};
