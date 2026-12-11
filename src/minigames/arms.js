// ===== ידיים — "טווח תנועה" =====
// כל חזרה = שתי לחיצות: אחת בשיא הכיווץ (ימין) ואחת בסיום הירידה (שמאל).
// מי שלוחץ רק למעלה מקבל חצי חזרה. הסמן נע כל הזמן ומאיץ עם החזרות.
import { C, track, zone, cursor, label, qualityColor } from './draw.js';

export default {
  id: 'arms',
  title: 'טווח תנועה',
  hint: 'רווח בשיא הכיווץ, ורווח שוב בסוף הירידה',
  reps: 8,

  create(api) {
    const d = api.difficulty;
    let pos = 0, dir = 1;
    let phase = 'up';           // up = מחכים ללחיצת הכיווץ, down = ללחיצת הירידה
    let upQuality = 0;
    let flash = 0, flashColor = C.green;

    // רוחב חלון ההצלחה מצטמצם עם הקושי; המהירות עולה עם כל חזרה בסט
    const band = 0.20 - d * 0.09;
    // חזרה שלמה = מעבר הלוך-חזור אחד. מכוון כך שחזרה לוקחת ~1.3 שניות בהתחלה
    // ויורדת לכ-0.9 בסוף הסט — קצב אימון אמיתי, לא המתנה לסמן.
    const speed = () => 1.35 + d * 0.75 + api.repIndex * 0.07;

    const TOP = 1 - band / 2;    // מרכז חלון הכיווץ
    const BOT = band / 2;        // מרכז חלון הירידה

    function judge(center) {
      const err = Math.abs(pos - center) / (band / 2);
      return Math.max(0, 1 - err);
    }

    return {
      update(dt) {
        pos += dir * speed() * dt;
        if (pos >= 1) { pos = 1; dir = -1; }
        if (pos <= 0) { pos = 0; dir = 1; }
        if (flash > 0) flash = Math.max(0, flash - dt * 3);
      },

      key(code, down) {
        if (!down || code !== 'Space') return;
        const center = phase === 'up' ? TOP : BOT;
        const q = judge(center);
        if (q <= 0) {
          flash = 1; flashColor = C.red;
          phase = 'up'; upQuality = 0;
          api.miss();
          return;
        }
        flash = 1; flashColor = qualityColor(q);
        if (phase === 'up') {
          upQuality = q;
          phase = 'down';
          api.sfx.tick();
        } else {
          phase = 'up';
          api.rep((upQuality + q) / 2);   // איכות החזרה = ממוצע שני הקצוות
        }
      },

      debug: () => ({ pos, dir, phase, band, TOP, BOT }),

      draw(ctx, w, h) {
        const x = 24, y = h / 2 - 17, tw = w - 48, th = 34;
        track(ctx, x, y, tw, th);
        // שני חלונות ההצלחה — הפעיל בולט, הבא דהוי
        const upOn = phase === 'up';
        zone(ctx, x, y, tw, th, 1 - band, 1, upOn ? 'rgba(89,217,140,.42)' : 'rgba(89,217,140,.12)');
        zone(ctx, x, y, tw, th, 0, band, upOn ? 'rgba(107,178,255,.12)' : 'rgba(107,178,255,.42)');
        cursor(ctx, x + pos * tw, y - 5, th + 10, flash > 0 ? flashColor : C.gold);
        label(ctx, 'ירידה', x + 6, y + th + 16, { size: 12, align: 'left', color: upOn ? C.dim : C.blue });
        label(ctx, 'כיווץ', x + tw - 6, y + th + 16, { size: 12, align: 'right', color: upOn ? C.green : C.dim });
        label(ctx, upOn ? 'עכשיו: כיווץ' : 'עכשיו: ירידה', x + tw / 2, y - 16,
          { size: 14, align: 'center', color: C.text, weight: 800 });
      },
    };
  },
};
