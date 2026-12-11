// ===== שפת הציור המשותפת לכל המיני-משחקים =====
// כל מיני-משחק מצייר על אותו קנבס, עם אותם צבעים ואותן צורות — כך שכולם
// מרגישים כמו חלק מאותו משחק גם כשהמכניקה שונה לגמרי.

export const C = {
  gold:   '#ffd76a',
  gold2:  '#ff9d3c',
  green:  '#59d98c',
  blue:   '#6bb2ff',
  red:    '#ff7a6b',
  purple: '#c78bff',
  text:   '#e8eef8',
  dim:    '#8b98ae',
  track:  'rgba(255,255,255,.07)',
  trackB: 'rgba(255,255,255,.14)',
};

// ---------- קנבס עם התאמה לצפיפות פיקסלים ----------
export function fitCanvas(canvas) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// מסלול בסיס (הרקע האפור של כל מד)
export function track(ctx, x, y, w, h, r = h / 2) {
  ctx.fillStyle = C.track;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = C.trackB;
  ctx.lineWidth = 1;
  ctx.stroke();
}

// מילוי מד (0..1) בצבע נתון, עם זוהר עדין
export function fill(ctx, x, y, w, h, frac, color, r = h / 2) {
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw <= 0.5) return;
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(x, y, fw, h);
  ctx.restore();
}

// אזור צבוע בתוך מסלול (למשל "אזור הצלחה")
export function zone(ctx, x, y, w, h, from, to, color, r = h / 2) {
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(x + from * w, y, (to - from) * w, h);
  ctx.restore();
}

// סמן אנכי זוהר
export function cursor(ctx, x, y, h, color = C.gold, w = 5) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.fillStyle = color;
  roundRect(ctx, x - w / 2, y, w, h, w / 2);
  ctx.fill();
  ctx.restore();
}

export function label(ctx, text, x, y, { size = 13, color = C.dim, align = 'right', weight = 700 } = {}) {
  ctx.font = `${weight} ${size}px -apple-system, "Segoe UI", Rubik, Arial, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

// עיגול מד (למשחקים שצריכים "דופק"/"אוויר")
export function ring(ctx, cx, cy, radius, frac, color, width = 7) {
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.track;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  if (frac > 0.001) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, frac));
    ctx.stroke();
  }
}

// דירוג איכות → צבע (משותף לכל המשחקים כדי שהמשמעות תהיה זהה)
export function qualityColor(q) {
  if (q >= 0.85) return C.green;
  if (q >= 0.55) return C.blue;
  if (q >= 0.3) return C.gold;
  return C.red;
}
