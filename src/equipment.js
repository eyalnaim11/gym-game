// ===== ציוד כושר פרוצדורלי — כל תחנה ב-3 רמות יוקרה =====
import * as THREE from 'three';
import { pbrMaterial } from './assets.js';
import { markShared } from './dispose.js';
import { PULLUP_BAR_HEIGHT, PULLUP_POST_HALF_WIDTH, BAG_HANG_HEIGHT, TREADMILL_BELT_HEIGHT } from './config.js';

// חומרים משותפים (נוצרים פעם אחת)
let M = null;
export function initEquipmentMaterials() {
  if (M) return;
  M = {
    ironOld:   new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 0.75, metalness: 0.65 }),
    iron:      new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.45, metalness: 0.8 }),
    chrome:    new THREE.MeshStandardMaterial({ color: 0xd8dde3, roughness: 0.12, metalness: 1.0 }),
    gold:      new THREE.MeshStandardMaterial({ color: 0xd4a642, roughness: 0.22, metalness: 1.0 }),
    rubber:    new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.95, metalness: 0 }),
    rubberRed: new THREE.MeshStandardMaterial({ color: 0x8c2e26, roughness: 0.9, metalness: 0 }),
    leather:   pbrMaterial('fabric_leather_01', { repeat: [1, 1], color: 0x9a4038 }),
    leatherBlk:pbrMaterial('fabric_leather_01', { repeat: [1, 1], color: 0x2a2c33 }),
    leatherWht:pbrMaterial('fabric_leather_01', { repeat: [1, 1], color: 0xcfd3d9 }),
    matOld:    new THREE.MeshStandardMaterial({ color: 0x4d5a66, roughness: 1 }),
    matNice:   new THREE.MeshStandardMaterial({ color: 0x3d6ea5, roughness: 0.9 }),
    matPro:    new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.85 }),
    plastic:   new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.5 }),
    neon:      new THREE.MeshStandardMaterial({ color: 0x59d98c, emissive: 0x59d98c, emissiveIntensity: 2.2 }),
  };
  // החומרים האלה נוצרים פעם אחת ומשמשים בכל בנייה מחדש של העולם —
  // הסימון מונע מ-disposeSubtree לשחרר אותם ולהשאיר ציוד שחור
  markShared(M);
}

function box(w, h, d, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, mat, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// משקולת יד בודדת
function dumbbell(mat, plateMat, len = 0.34, plateR = 0.085) {
  const g = new THREE.Group();
  const bar = cyl(0.021, 0.021, len, mat, 12); bar.rotation.z = Math.PI / 2; g.add(bar);
  for (const s of [-1, 1]) {
    const p1 = cyl(plateR, plateR, 0.055, plateMat, 18);
    p1.rotation.z = Math.PI / 2; p1.position.x = s * (len / 2 - 0.05);
    const p2 = cyl(plateR * 0.8, plateR * 0.8, 0.045, plateMat, 18);
    p2.rotation.z = Math.PI / 2; p2.position.x = s * (len / 2 - 0.115);
    g.add(p1, p2);
  }
  return g;
}

// מוט עם פלטות
function barbell(mat, plateMat, len = 1.9, plateR = 0.2) {
  const g = new THREE.Group();
  const bar = cyl(0.016, 0.016, len, mat, 12); bar.rotation.z = Math.PI / 2; g.add(bar);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
    const p = cyl(plateR - i * 0.05, plateR - i * 0.05, 0.045, plateMat, 24);
    p.rotation.z = Math.PI / 2;
    p.position.x = s * (len / 2 - 0.12 - i * 0.055);
    g.add(p);
  }
  return g;
}

// ---------- ידיים: עמדת משקולות ----------
function armsStation(level) {
  const g = new THREE.Group();
  const takeable = [];
  if (level === 1) {
    // שתי משקולות חלודות זרוקות על הרצפה — שתיהן ניתנות ללקיחה
    const d1 = dumbbell(M.ironOld, M.ironOld); d1.position.set(-0.18, 0.085, 0.05); d1.rotation.y = 0.5;
    const d2 = dumbbell(M.ironOld, M.ironOld); d2.position.set(0.2, 0.085, -0.1); d2.rotation.y = -0.9;
    g.add(d1, d2);
    takeable.push(d1, d2);
  } else {
    // מעמד משקולות
    const frameMat = level === 3 ? M.chrome : M.iron;
    const plateMat = level === 3 ? M.rubberRed : M.rubber;
    for (const s of [-1, 1]) {
      const leg = box(0.06, 0.72, 0.5, frameMat); leg.position.set(s * 0.55, 0.36, 0); g.add(leg);
    }
    for (let row = 0; row < 2; row++) {
      const shelf = box(1.16, 0.04, 0.42, frameMat);
      shelf.position.set(0, 0.28 + row * 0.36, 0); shelf.rotation.x = -0.25; g.add(shelf);
      const n = level === 3 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const d = dumbbell(level === 3 ? M.chrome : M.iron, plateMat, 0.3, 0.07);
        d.position.set(-0.35 + i * (0.75 / (n - 1)), 0.36 + row * 0.36, 0.02);
        d.rotation.x = -0.25;
        g.add(d);
        // משקולת אחת מכל מדף — שתיים בסה"כ — ניתנות ללקיחה (תואם לזוג בידי השחקן)
        if (i === 0) takeable.push(d);
      }
    }
    if (level === 3) {
      const glow = box(1.16, 0.02, 0.02, M.neon); glow.position.set(0, 0.75, 0.22); g.add(glow);
    }
  }
  g.userData.takeableProps = takeable;
  return g;
}

// ---------- חזה: ספסל לחיצה (בכל הרמות — שוכבים עליו ודוחפים מוט) ----------
function chestStation(level) {
  const g = new THREE.Group();
  const padMat = level === 3 ? M.leatherWht : (level === 2 ? M.leatherBlk : M.leather);
  const frameMat = level === 3 ? M.chrome : (level === 2 ? M.iron : M.ironOld);

  // הספסל — לאורך ציר Z המקומי
  const pad = box(0.44, 0.09, 1.35, padMat); pad.position.y = 0.46; g.add(pad);
  if (level === 1) {
    // רגליים דקות ורעועות
    for (const [x, z] of [[-0.15, -0.55], [0.15, -0.57], [-0.15, 0.55], [0.15, 0.57]]) {
      const leg = cyl(0.025, 0.025, 0.44, frameMat, 10); leg.position.set(x, 0.22, z); g.add(leg);
    }
  } else {
    // בסיס מסיבי
    const baseF = box(0.5, 0.07, 0.12, frameMat); baseF.position.set(0, 0.035, 0.55); g.add(baseF);
    const baseB = box(0.5, 0.07, 0.12, frameMat); baseB.position.set(0, 0.035, -0.55); g.add(baseB);
    const legF = box(0.09, 0.4, 0.09, frameMat); legF.position.set(0, 0.22, 0.55); g.add(legF);
    const legB = box(0.09, 0.4, 0.09, frameMat); legB.position.set(0, 0.22, -0.55); g.add(legB);
  }

  // עמודי מתלה בצד הראש (רמה 2+) — בלי מוט, המוט בידיים של השחקן
  if (level >= 2) {
    for (const s of [-1, 1]) {
      const post = box(0.07, 1.05, 0.07, frameMat);
      post.position.set(s * 0.55, 0.52, -0.62); g.add(post);
      const hook = box(0.09, 0.055, 0.14, frameMat);
      hook.position.set(s * 0.55, 1.0, -0.55); g.add(hook);
    }
  }
  if (level === 3) {
    const glow = box(1.15, 0.025, 0.025, M.neon);
    glow.position.set(0, 1.07, -0.62); g.add(glow);
  }
  return g;
}

// ---------- רגליים: עמדת סקוואט ----------
function legsStation(level) {
  const g = new THREE.Group();
  let bbRef = null;
  if (level === 1) {
    // מוט ישן נשען על מעמד פשוט
    for (const s of [-1, 1]) {
      const post = box(0.07, 1.15, 0.07, M.ironOld); post.position.set(s * 0.8, 0.575, 0); g.add(post);
      const hook = box(0.09, 0.06, 0.16, M.ironOld); hook.position.set(s * 0.8, 1.08, 0.06); g.add(hook);
    }
    const bb = barbell(M.ironOld, M.ironOld, 1.9, 0.16); bb.position.set(0, 1.14, 0.05); g.add(bb);
    bbRef = bb;
  } else {
    const frameMat = level === 3 ? M.chrome : M.iron;
    const plateMat = level === 3 ? M.rubberRed : M.rubber;
    // כלוב: 4 עמודים + קורות
    const h = 2.05;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const post = box(0.08, h, 0.08, frameMat);
      post.position.set(sx * 0.85, h / 2, sz * 0.55); g.add(post);
    }
    for (const sx of [-1, 1]) {
      const beam = box(0.08, 0.08, 1.15, frameMat); beam.position.set(sx * 0.85, h, 0); g.add(beam);
      const hook = box(0.1, 0.07, 0.15, frameMat); hook.position.set(sx * 0.85, 1.72, 0.62); g.add(hook);
    }
    const top = box(1.78, 0.08, 0.08, frameMat); top.position.set(0, h, -0.55); g.add(top);
    // המוט מאוחסן גבוה — בזמן סקוואט השחקן מחזיק מוט משלו על הכתפיים
    const bb = barbell(frameMat === M.chrome ? M.chrome : M.iron, plateMat, 2.0, 0.21);
    bb.position.set(0, 1.79, 0.62); g.add(bb);
    bbRef = bb;
    // פלטות רזרביות על העמוד
    for (let i = 0; i < (level === 3 ? 3 : 2); i++) {
      const p = cyl(0.19, 0.19, 0.04, plateMat, 24);
      p.rotation.x = Math.PI / 2;
      p.position.set(-0.85, 0.5, -0.55 + 0.001); p.position.y = 0.3 + i * 0.1;
      g.add(p);
    }
    if (level === 3) {
      const glow = box(1.78, 0.025, 0.025, M.neon); glow.position.set(0, h + 0.06, 0.55); g.add(glow);
    }
  }
  // המוט המאוחסן — ניתן ללקיחה (השחקן מחזיק מוט משלו על הכתפיים בזמן הסקוואט)
  g.userData.takeableProps = bbRef ? [bbRef] : [];
  return g;
}

// ---------- בטן: מזרן כפיפות בטן (שוכבים עליו — חייב להישאר פנוי) ----------
function coreStation(level) {
  const g = new THREE.Group();
  if (level === 1) {
    const mat = box(0.62, 0.025, 1.7, M.matOld); mat.position.y = 0.013; mat.rotation.y = 0.06; g.add(mat);
  } else if (level === 2) {
    const mat = box(0.68, 0.045, 1.8, M.matNice); mat.position.y = 0.023; g.add(mat);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 16), M.rubberRed);
    ball.castShadow = true; ball.position.set(0.62, 0.13, 0.8); g.add(ball);
  } else {
    // מזרן מקצועי רחב — פתוח לשכיבה, אביזרים בצד
    const mat = box(0.8, 0.055, 1.9, M.matPro); mat.position.y = 0.028; g.add(mat);
    const glow = box(0.82, 0.02, 0.02, M.neon); glow.position.set(0, 0.06, 0.96); g.add(glow);
    const glow2 = box(0.82, 0.02, 0.02, M.neon); glow2.position.set(0, 0.06, -0.96); g.add(glow2);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 16), M.rubberRed);
    ball.castShadow = true; ball.position.set(0.68, 0.14, 0.7); g.add(ball);
    // קטלבל בצד
    const kb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), M.iron);
    kb.castShadow = true; kb.position.set(0.68, 0.11, -0.6); g.add(kb);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 8, 20, Math.PI), M.iron);
    handle.position.set(0.68, 0.22, -0.6); handle.castShadow = true; g.add(handle);
  }
  return g;
}

// ---------- מתח: שני עמודים + מוט עליון, בסיס יציב ----------
function pullupStation(level) {
  const g = new THREE.Group();
  const frameMat = level === 3 ? M.chrome : (level === 2 ? M.iron : M.ironOld);
  const barMat = level === 3 ? M.chrome : M.iron;
  const H = PULLUP_BAR_HEIGHT;
  const px = PULLUP_POST_HALF_WIDTH;
  const baseDepth = 0.85;
  for (const s of [-1, 1]) {
    const post = box(0.08, H, 0.08, frameMat); post.position.set(s * px, H / 2, 0); g.add(post);
    // רגל בסיס לאורך Z, ממורכזת בדיוק על העמוד — יציבות אמיתית כמו במתקן מתח בפועל
    const foot = box(0.1, 0.06, baseDepth, frameMat); foot.position.set(s * px, 0.03, 0.1); g.add(foot);
  }
  // קורת רוחב נמוכה בין שתי רגלי הבסיס — מחברת אותן לפריים יציב אחד (במקום תמיכות אלכסוניות מרחפות)
  const lowBeam = box(px * 2 + 0.1, 0.05, 0.09, frameMat);
  lowBeam.position.set(0, 0.13, 0.1); g.add(lowBeam);
  // מוט עליון
  const bar = cyl(0.021, 0.021, px * 2 + 0.16, barMat, 16);
  bar.rotation.z = Math.PI / 2; bar.position.set(0, H, 0);
  g.add(bar);
  if (level >= 2) {
    const topBeam = box(px * 2 + 0.14, 0.07, 0.07, frameMat);
    topBeam.position.set(0, H + 0.08, 0); g.add(topBeam);
  }
  if (level === 3) {
    const glow = box(px * 2 + 0.06, 0.02, 0.02, M.neon); glow.position.set(0, H + 0.16, 0); g.add(glow);
    const glow2 = box(0.02, 0.02, baseDepth + 0.1, M.neon); glow2.position.set(-px, 0.065, 0.1); g.add(glow2);
    const glow3 = box(0.02, 0.02, baseDepth + 0.1, M.neon); glow3.position.set(px, 0.065, 0.1); g.add(glow3);
  }
  g.userData.takeableProps = [];
  return g;
}

// ---------- שק אגרוף: תלוי משרשרת על זרוע, מתנדנד ----------
function bagStation(level) {
  const g = new THREE.Group();
  const frameMat = level === 3 ? M.chrome : (level === 2 ? M.iron : M.ironOld);
  const bagMat = level === 3 ? M.leatherWht : (level === 2 ? M.leatherBlk : M.leather);
  const chainMat = new THREE.MeshStandardMaterial({ color: 0x585d63, roughness: 0.4, metalness: 0.9 });
  const armH = 2.55, armReach = 0.55;
  const post = box(0.09, armH, 0.09, frameMat); post.position.set(-armReach, armH / 2, 0); g.add(post);
  const arm = box(armReach * 1.15, 0.08, 0.08, frameMat); arm.position.set(-armReach / 2 + 0.06, armH - 0.045, 0); g.add(arm);
  const base = cyl(0.3, 0.34, 0.06, frameMat, 16); base.position.set(-armReach, 0.03, 0); g.add(base);
  // שרשרת בין קצה הזרוע לתלייה
  const chainLen = Math.max(0.1, armH - 0.08 - BAG_HANG_HEIGHT);
  const chain = cyl(0.012, 0.012, chainLen, chainMat, 8);
  chain.position.set(0, BAG_HANG_HEIGHT + chainLen / 2, 0); g.add(chain);
  // ציר תלייה + השק — ref שמתעדכן מבחוץ לנדנוד (equipment.js לא מזיז אותו בעצמו)
  const pivot = new THREE.Group();
  pivot.position.set(0, BAG_HANG_HEIGHT, 0);
  g.add(pivot);
  const bagH = 0.85, bagR = 0.19;
  const bagMesh = new THREE.Mesh(new THREE.CapsuleGeometry(bagR, bagH - 2 * bagR, 8, 16), bagMat);
  bagMesh.position.y = -bagH / 2; bagMesh.castShadow = true; bagMesh.receiveShadow = true;
  pivot.add(bagMesh);
  if (level >= 2) {
    for (const t of [0.28, 0.52, 0.76]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(bagR * 1.03, 0.012, 6, 20), frameMat);
      ring.rotation.x = Math.PI / 2; ring.position.y = -bagH * t; pivot.add(ring);
    }
  }
  if (level === 3) {
    const glow = box(0.42, 0.02, 0.02, M.neon); glow.position.set(-armReach, armH + 0.06, 0); g.add(glow);
  }
  g.userData.takeableProps = [];
  g.userData.bagGroup = pivot; // מתנדנד — עודכן מבחוץ (player.js) לפי חזרות פגיעה
  return g;
}

// ---------- הליכון: בסיס, חגורה, מעקות, לוח תצוגה זוהר ----------
function treadmillStation(level) {
  const g = new THREE.Group();
  const frameMat = level === 3 ? M.chrome : (level === 2 ? M.iron : M.ironOld);
  const beltMat = pbrMaterial('rubber_tiles', { repeat: [1, 2.4], color: 0x14161a, roughness: 0.85 });
  const beltLen = 1.5, beltW = 0.55;
  const deck = box(beltW + 0.1, 0.14, beltLen + 0.14, frameMat); deck.position.y = 0.07; g.add(deck);
  const belt = box(beltW, 0.02, beltLen, beltMat); belt.position.y = TREADMILL_BELT_HEIGHT; g.add(belt);
  const railH = 1.0;
  for (const s of [-1, 1]) {
    const rail = box(0.05, railH, 0.05, frameMat);
    rail.position.set(s * beltW / 2, railH / 2 + TREADMILL_BELT_HEIGHT, -beltLen / 2 + 0.15);
    g.add(rail);
  }
  const handleBar = cyl(0.02, 0.02, beltW + 0.1, frameMat, 12);
  handleBar.rotation.z = Math.PI / 2;
  handleBar.position.set(0, railH + TREADMILL_BELT_HEIGHT, -beltLen / 2 + 0.15);
  g.add(handleBar);
  const consoleBox = box(beltW * 0.7, 0.35, 0.05, frameMat);
  consoleBox.position.set(0, railH + TREADMILL_BELT_HEIGHT + 0.05, -beltLen / 2 + 0.1);
  consoleBox.rotation.x = -0.35; g.add(consoleBox);
  const screenGlow = new THREE.Mesh(new THREE.PlaneGeometry(beltW * 0.55, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x59d98c, emissive: 0x59d98c, emissiveIntensity: level === 3 ? 2.4 : 1.6 }));
  screenGlow.position.set(0, railH + TREADMILL_BELT_HEIGHT + 0.16, -beltLen / 2 + 0.135);
  screenGlow.rotation.x = -0.35; g.add(screenGlow);
  if (level === 3) {
    const glow = box(beltW + 0.14, 0.02, 0.02, M.neon); glow.position.set(0, 0.005, beltLen / 2 + 0.02); g.add(glow);
  }
  g.userData.takeableProps = [];
  return g;
}

const BUILDERS = {
  arms: armsStation, chest: chestStation, legs: legsStation, core: coreStation,
  pullup: pullupStation, bag: bagStation, treadmill: treadmillStation,
};

// בונה תחנה; מחזיר group. world.js אחראי על מיקום וסיבוב.
export function buildStation(group, level) {
  initEquipmentMaterials();
  return BUILDERS[group](level);
}
