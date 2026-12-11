// ===== שחייה — "נשימה" =====
// הסמן נע. בירוק = חתירה (מתקדמים, האוויר יורד). מדי כמה חתירות החלון
// הופך לכחול = חלון נשימה: לחיצה שם ממלאת אוויר. אוויר שנגמר = בליעת מים.
import { C, track, zone, fill, cursor, label, qualityColor } from './draw.js';

export default {
  id: 'swim',
  title: 'נשימה',
  hint: 'רווח בירוק לחתירה, ובכחול לנשימה — אל תיגמר לך האוויר',
  reps: 8,

  create(api) {
    const d = api.difficulty;
    let pos = 0, dir = 1;
    let air = 1;
    let breathing = false;      // האם החלון הנוכחי הוא חלון נשימה
    let strokesSinceBreath = 0;
    let zs = 0.4, zw = 0.2;
    let flash = 0, flashColor = C.green;

    const width = () => 0.22 - d * 0.1;
    const speed = () => 0.6 + d * 0.45 + api.repIndex * 0.04;
    const airDrain = () => 0.075 + d * 0.055;
    const BREATH_EVERY = 3;

    function newWindow() {
      zw = width();
      zs = 0.06 + Math.random() * (0.88 - zw);
      breathing = strokesSinceBreath >= BREATH_EVERY;
    }
    newWindow();

    return {
      update(dt) {
        pos += dir * speed() * dt;
        if (pos >= 1) { pos = 1; dir = -1; }
        if (pos <= 0) { pos = 0; dir = 1; }
        air -= airDrain() * dt;
        if (air <= 0) {
          air = 0.45;
          strokesSinceBreath = 0;
          flash = 1; flashColor = C.red;
          newWindow();
          api.miss('בלעת מים!');
        }
        if (flash > 0) flash = Math.max(0, flash - dt * 3);
      },

      key(code, down) {
        if (!down || code !== 'Space') return;
        const center = zs + zw / 2;
        const q = 1 - Math.min(1, Math.abs(pos - center) / (zw / 2));
        if (q <= 0) {
          flash = 1; flashColor = C.red;
          api.miss();
          newWindow();
          return;
        }
        if (breathing) {
          air = Math.min(1, air + 0.45 + q * 0.3);
          strokesSinceBreath = 0;
          flash = 1; flashColor = C.blue;
          api.sfx.breath();
        } else {
          strokesSinceBreath++;
          air -= 0.03;
          flash = 1; flashColor = qualityColor(q);
          // איכות החתירה מושפעת גם מכמה אוויר יש — שחייה חנוקה היא שחייה גרועה
          api.rep(Math.max(0.25, q * (0.55 + air * 0.45)));
        }
        newWindow();
      },

      debug: () => ({ pos, dir, air, breathing, zs, zw }),

      draw(ctx, w, h) {
        const x = 24, y = h / 2 - 20, tw = w - 48, th = 32;
        track(ctx, x, y, tw, th);
        zone(ctx, x, y, tw, th, zs, zs + zw,
          breathing ? 'rgba(107,178,255,.5)' : 'rgba(89,217,140,.42)');
        cursor(ctx, x + pos * tw, y - 5, th + 10, flash > 0 ? flashColor : C.gold);
        label(ctx, breathing ? 'חלון נשימה — קח אוויר!' : 'חתירה',
          x + tw / 2, y - 16, { size: 14, align: 'center', color: breathing ? C.blue : C.text, weight: 800 });

        const ax = 24, ay = h - 22, aw = w - 48;
        track(ctx, ax, ay, aw, 10);
        fill(ctx, ax, ay, aw, 10, air, air < 0.25 ? C.red : (air < 0.5 ? C.gold : C.blue));
        label(ctx, 'אוויר', ax + aw - 2, ay - 10, { size: 11, align: 'right', color: air < 0.25 ? C.red : C.dim });
      },
    };
  },
};
