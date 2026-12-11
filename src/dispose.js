// ===== שחרור זיכרון של קבוצות שנבנות מחדש (בית/חוץ/בריכה) =====
// כל בנייה מחדש (קניית בית, שדרוג ציוד) יוצרת גיאומטריות וחומרים חדשים.
// בלי שחרור הם נשארים על כרטיס המסך לנצח ומצטברים.
//
// שני דברים שאסור לשחרר:
// 1. חומרים משותפים (equipment.js יוצר אותם פעם אחת ומשתמש בהם בכל בנייה) —
//    מסומנים ב-__shared ולכן מדולגים.
// 2. טקסטורות — assets.js שומר אותן ב-cache ומשתף בין כל הבניות. שחרור שלהן
//    היה גורם למרקמים שחורים בבנייה הבאה.

export function disposeSubtree(obj) {
  if (!obj) return;
  obj.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    const m = o.material;
    if (!m) return;
    if (Array.isArray(m)) m.forEach(disposeMaterial);
    else disposeMaterial(m);
  });
}

function disposeMaterial(mat) {
  if (!mat || mat.__shared || mat.__disposed) return;
  mat.__disposed = true;
  mat.dispose();
}

// מסמן חומרים כמשותפים — לקריאה פעם אחת על חומרים שנוצרים ברמת המודול
export function markShared(materials) {
  for (const m of Object.values(materials)) {
    if (m && m.isMaterial) m.__shared = true;
  }
  return materials;
}
