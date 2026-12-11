// ===== מתח — "נגד הכבידה" =====
// הגובה יורד כל הזמן. כל לחיצה מרימה קצת. צריך להגיע לקו הסנטר לפני
// שהאחיזה נגמרת — והאחיזה נשחקת מהר יותר ככל שאתה גבוה יותר.
import { C, track, fill, label, ring, qualityColor, roundRect } from './draw.js';

export default {
  id: 'pullup',
  title: 'נגד הכבידה',
  hint: 'לחץ רווח שוב ושוב כדי להתרומם לפני שהאחיזה נגמרת',
  reps: 6,

  create(api) {
    const d = api.difficulty;
    let height = 0;
    let grip = 1;
    let flash = 0, flashColor = C.green;
    let shake = 0;

    const gravity = () => 0.42 + d * 0.3 + api.repIndex * 0.03;
    const impulse = () => 0.225 - d * 0.045;
    const gripDrain = () => 0.12 + d * 0.1;
    // אי אפשר למשוך מתח 60 פעם בשנייה. לחיצה מהירה מדי לא מרימה — היא רק
    // שורפת אחיזה. בלי זה אפשר היה לסיים סט בשתי שניות בלחיצות עיוורות.
    const MIN_INTERVAL = 0.16;
    let since = MIN_INTERVAL;

    return {
      update(dt) {
        since += dt;
        height = Math.max(0, height - gravity() * dt);
        // האחיזה נשחקת תמיד, ובגובה גבוה — הרבה יותר מהר
        grip -= (gripDrain() + height * 0.22) * dt;
        if (grip <= 0) {
          grip = 0.55;   // נופלים מהמוט, אבל ממשיכים לסט הבא עם אחיזה חלקית
          height = 0;
          flash = 1; flashColor = C.red;
          shake = 1;
          api.miss('האחיזה נשמטה!');
        }
        if (flash > 0) flash = Math.max(0, flash - dt * 3);
        if (shake > 0) shake = Math.max(0, shake - dt * 4);
      },

      key(code, down) {
        if (!down || code !== 'Space') return;
        if (since < MIN_INTERVAL) {     // לחיצה מוקדמת מדי — בזבוז אחיזה, בלי הרמה
          since = 0;
          grip = Math.max(0.01, grip - 0.045);
          flash = 1; flashColor = C.red;
          return;
        }
        since = 0;
        height += impulse();
        api.sfx.tick();
        if (height >= 1) {
          const q = Math.max(0.3, Math.min(1, grip * 1.25));  // איכות = כמה אחיזה נשארה
          flash = 1; flashColor = qualityColor(q);
          height = 0;
          grip = Math.min(1, grip + 0.16);   // רגע נשימה אחרי חזרה מוצלחת
          api.rep(q);
        }
      },

      debug: () => ({ height, grip, since, MIN_INTERVAL }),

      draw(ctx, w, h) {
        const jitter = shake > 0 ? Math.sin(shake * 40) * 3 : 0;
        const bw = 108, bh = h - 52, by = 14;
        const barX = w / 2 - bw / 2 + jitter;

        // עמודת הגובה — אנכית, כמו התרגיל עצמו
        ctx.fillStyle = C.track;
        roundRect(ctx, barX, by, bw, bh, 12); ctx.fill();
        ctx.strokeStyle = C.trackB; ctx.lineWidth = 1; ctx.stroke();
        const fh = height * bh;
        ctx.save();
        roundRect(ctx, barX, by, bw, bh, 12); ctx.clip();
        ctx.fillStyle = flash > 0 ? flashColor : C.blue;
        ctx.fillRect(barX, by + bh - fh, bw, fh);
        ctx.restore();

        // קו הסנטר בראש העמודה
        ctx.strokeStyle = C.gold; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(barX - 10, by + 3); ctx.lineTo(barX + bw + 10, by + 3); ctx.stroke();
        ctx.setLineDash([]);
        label(ctx, 'קו הסנטר', barX - 18, by + 3, { size: 11, align: 'right', color: C.gold });

        // חיווי קצב המשיכה — מימין לעמודה, לא מתחתיה
        const ready = Math.min(1, since / MIN_INTERVAL);
        const cx = barX + bw + 18, cy = by + bh / 2;
        ring(ctx, cx + 20, cy, 15, ready, ready >= 1 ? C.green : C.dim, 4);
        label(ctx, ready >= 1 ? 'משוך' : 'המתן', cx + 20, cy,
          { size: 11, align: 'center', color: ready >= 1 ? C.green : C.dim, weight: 800 });

        // מד אחיזה בתחתית
        const gx = 24, gy = h - 26, gw = w - 48;
        track(ctx, gx, gy, gw, 11);
        fill(ctx, gx, gy, gw, 11, grip, grip < 0.3 ? C.red : (grip < 0.6 ? C.gold : C.green));
        label(ctx, 'אחיזה', gx + gw - 4, gy - 11, { size: 11, align: 'right',
          color: grip < 0.3 ? C.red : C.dim });
      },
    };
  },
};
