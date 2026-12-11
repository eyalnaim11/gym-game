// ===== הבריכה: נבנית לפי שלב הבית (tier), משתדרגת מ"עגולה קטנה" ל"יוקרתית" =====
// מהבית ה-2 (tier>=1) ואילך. עומק חזותי אחיד ~1.2מ' בכל השלבים — רואים את רצפת
// הבריכה מבעד למים השקופים. תאורה תת-מימית (tier 3 בלבד) מחוברת ל-timeOfDay של outdoor.
import * as THREE from 'three';
import { pbrMaterial } from './assets.js';
import { state } from './state.js';
import { NEW_STATIONS, NEW_EQUIPMENT_LEVELS } from './config.js';
import { disposeSubtree } from './dispose.js';

const WATER_Y = -0.02;   // פני המים — מעט שקוע מתחת לדק (מדרגה קלה כלפי מטה, כמו בריכה אמיתית)
const DECK_Y = 0.05;     // גובה הדק/שפת האבן מעל הקרקע
const FLOOR_Y = -1.2;    // רצפת הבריכה (עומק חזותי אחיד)
const RIPPLE_DURATION = 1.1;
const RIPPLE_COUNT = 8;

// פרמטרים לכל שלב (מקביל למספור houseTier: 0=דירה ללא בריכה, 1..4 = בתים 2..5)
const TIER_CFG = [
  null,
  { shape: 'round', r: 2.2, deckPad: 0.9, waterColor: 0x39c9cf, rimH: 0.14, deckColor: 0xd6d0c2 },
  { shape: 'rect', w: 6, d: 3.5, deckPad: 1.3, waterColor: 0x2fb3c0, rimH: 0.2, deckTex: 'old_wood_floor', deckTint: 0xc9a670, stoneEdge: true },
  { shape: 'rect', w: 9, d: 4.5, deckPad: 1.9, waterColor: 0x1f9fc4, rimH: 0.28, deckTex: 'marble_tiles', deckTint: 0xf0ece2, ladder: true, loungers: true, underwaterLights: true },
  { shape: 'rect', w: 13, d: 6, deckPad: 2.3, waterColor: 0x1a8fc9, rimH: 0.32, deckTex: 'marble_tiles', deckTint: 0xf5f0e0,
    ladder: true, loungers: true, umbrellas: true, underwaterLights: true, colorfulLights: true, waterfall: true },
];

// ---------- מיקום/מידות הבריכה — פונקציה טהורה (בלי בניית מש) כדי ש-world.js יוכל
// להעביר את המלבן ליער/פרחים/וכו' לפני שהם נבנים, ולמנוע חפיפה ----------
export function computePoolFootprint(houseRect, tier) {
  const cfg = TIER_CFG[tier];
  if (!cfg) return null;
  const halfW = cfg.shape === 'round' ? cfg.r : cfg.w / 2;
  const halfD = cfg.shape === 'round' ? cfg.r : cfg.d / 2;
  const gap = 2.0; // מרווח הליכה בין קיר הבית האחורי לדק הבריכה
  const cx = houseRect.minX * 0.35; // צד מערבי, לא צמוד לקיר
  const cz = houseRect.minZ - gap - halfD - cfg.deckPad;
  const deckHalfW = halfW + cfg.deckPad, deckHalfD = halfD + cfg.deckPad;
  return {
    cfg, cx, cz, halfW, halfD, deckHalfW, deckHalfD,
    // מלבן החסימה עבור יער/פרחים/סלעים — עם רווח ביטחון נוסף
    avoidRect: { minX: cx - deckHalfW - 1.2, maxX: cx + deckHalfW + 1.2, minZ: cz - deckHalfD - 1.2, maxZ: cz + deckHalfD + 1.2 },
    // חור בקרקע (בדיוק בגודל שטח המים) — קרקע ה-outdoor היא מישור ענק שחוצה גם את
    // אזור הבריכה; בלי חור היא הייתה חוסמת/מתנגשת עם רצפת הבריכה (שנמוכה ממנה)
    groundHoleRect: { minX: cx - halfW, maxX: cx + halfW, minZ: cz - halfD, maxZ: cz + halfD },
  };
}

let poolGroup = null;

export function buildPool(scene, houseRect, tier) {
  if (poolGroup) {
    scene.remove(poolGroup);
    disposeSubtree(poolGroup);
  }
  poolGroup = null;

  const fp = computePoolFootprint(houseRect, tier);
  if (!fp) return null; // דירה מוזנחת — אין בריכה

  const { cfg, cx, cz, halfW, halfD, deckHalfW, deckHalfD } = fp;
  poolGroup = new THREE.Group();
  scene.add(poolGroup);

  // ---------- שחייה: תחום התנועה בתוך המים ----------
  const swimBounds = cfg.shape === 'round'
    ? { shape: 'circle', cx, cz, r: halfW }
    : { shape: 'rect', minX: cx - halfW, maxX: cx + halfW, minZ: cz - halfD, maxZ: cz + halfD };

  // ---------- קולידר הליכה רגילה (AABB — גם לבריכה עגולה, שמרני מעט בפינות) ----------
  const colliders = [{ minX: cx - halfW, maxX: cx + halfW, minZ: cz - halfD, maxZ: cz + halfD, name: 'pool-rim-' + tier }];

  // ---------- דק/שפה ----------
  const deckMat = cfg.deckTex
    ? pbrMaterial(cfg.deckTex, { repeat: [Math.max(2, deckHalfW), Math.max(2, deckHalfD)], color: cfg.deckTint })
    : new THREE.MeshStandardMaterial({ color: cfg.deckColor, roughness: 0.85 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: cfg.stoneEdge ? 0xcfc9bb : (cfg.deckColor || 0xcfc9bb), roughness: 0.6 });

  if (cfg.shape === 'round') {
    const ring = new THREE.Mesh(new THREE.RingGeometry(halfW, deckHalfW, 40), deckMat);
    ring.rotation.x = -Math.PI / 2; ring.position.set(cx, DECK_Y, cz);
    ring.receiveShadow = true;
    poolGroup.add(ring);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(halfW + 0.03, cfg.rimH * 0.5, 10, 40), edgeMat);
    rim.rotation.x = Math.PI / 2; rim.position.set(cx, DECK_Y - cfg.rimH * 0.25, cz);
    poolGroup.add(rim);
  } else {
    // דק כ"מסגרת" (4 רצועות) סביב שטח המים — נמנע מ"חור" בגיאומטריה
    const stripT = cfg.deckPad;
    const mkStrip = (w, d, x, z) => {
      const s = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), deckMat);
      s.position.set(x, DECK_Y - 0.04, z);
      s.receiveShadow = true; s.castShadow = true;
      poolGroup.add(s);
    };
    mkStrip(halfW * 2 + stripT * 2, stripT, cx, cz + halfD + stripT / 2); // צפוני (קרוב לבית)
    mkStrip(halfW * 2 + stripT * 2, stripT, cx, cz - halfD - stripT / 2); // דרומי
    mkStrip(stripT, halfD * 2, cx + halfW + stripT / 2, cz);             // מזרחי
    mkStrip(stripT, halfD * 2, cx - halfW - stripT / 2, cz);             // מערבי
    // שפת אבן דקה על היקף המים
    const edgeT = 0.1;
    const mkEdge = (w, d, x, z) => {
      const e = new THREE.Mesh(new THREE.BoxGeometry(w, cfg.rimH, d), edgeMat);
      e.position.set(x, DECK_Y - cfg.rimH / 2 + 0.02, z);
      e.castShadow = true;
      poolGroup.add(e);
    };
    mkEdge(halfW * 2 + edgeT * 2, edgeT, cx, cz + halfD + edgeT / 2);
    mkEdge(halfW * 2 + edgeT * 2, edgeT, cx, cz - halfD - edgeT / 2);
    mkEdge(edgeT, halfD * 2, cx + halfW + edgeT / 2, cz);
    mkEdge(edgeT, halfD * 2, cx - halfW - edgeT / 2, cz);
  }

  // ---------- בריכה (רצפה + דפנות פנימיות, נראות מבעד למים) ----------
  const basinMat = pbrMaterial('marble_tiles', { repeat: [Math.max(2, halfW), Math.max(2, halfD)], color: 0xcfeaec });
  basinMat.side = THREE.DoubleSide;
  if (cfg.shape === 'round') {
    const floor = new THREE.Mesh(new THREE.CircleGeometry(halfW * 0.98, 32), basinMat);
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, FLOOR_Y, cz);
    poolGroup.add(floor);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(halfW, halfW, DECK_Y - FLOOR_Y, 32, 1, true), basinMat);
    wall.position.set(cx, (FLOOR_Y + DECK_Y) / 2, cz);
    poolGroup.add(wall);
  } else {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 1.96, halfD * 1.96), basinMat);
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, FLOOR_Y, cz);
    poolGroup.add(floor);
    const wallH = DECK_Y - FLOOR_Y, wallY = (FLOOR_Y + DECK_Y) / 2;
    const mkWall = (w, x, z, ry) => {
      const wm = new THREE.Mesh(new THREE.PlaneGeometry(w, wallH), basinMat);
      wm.position.set(x, wallY, z); wm.rotation.y = ry;
      poolGroup.add(wm);
    };
    mkWall(halfW * 2, cx, cz + halfD, Math.PI);
    mkWall(halfW * 2, cx, cz - halfD, 0);
    mkWall(halfD * 2, cx + halfW, cz, -Math.PI / 2);
    mkWall(halfD * 2, cx - halfW, cz, Math.PI / 2);
  }

  // ---------- מים (משטח שקוף-טורקיז עם גלים עדינים) ----------
  // הערה: roughness/metalness נמוכים מדי (זכוכית-מראה) יצרו כתמי הבזק לא אחידים מה-HDRI
  // (במיוחד בשמש נמוכה) שגרמו לחלקים גדולים מהמשטח להיראות כהים/חסרים. עם roughness
  // גבוה יותר וקצת פחות envMapIntensity המשטח קורא כטורקיז אחיד עם ברק עדין בלבד.
  const waterMat = new THREE.MeshStandardMaterial({
    color: cfg.waterColor, transparent: true, opacity: 0.82, roughness: 0.35, metalness: 0.02,
    envMapIntensity: 0.3, side: THREE.DoubleSide,
    emissive: new THREE.Color(cfg.waterColor), emissiveIntensity: 0.05,
  });
  let waterGeo, waterMesh;
  if (cfg.shape === 'round') {
    waterGeo = new THREE.CircleGeometry(halfW * 0.985, 40, 0);
  } else {
    waterGeo = new THREE.PlaneGeometry(halfW * 1.97, halfD * 1.97, Math.max(10, Math.round(halfW * 3)), Math.max(8, Math.round(halfD * 3)));
  }
  waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(cx, WATER_Y, cz);
  waterMesh.frustumCulled = false; // הגיאומטריה מתעדכנת כל פריים (גלים) — לא סומכים על bounding sphere ישן
  poolGroup.add(waterMesh);
  const waterBasePos = waterGeo.attributes.position.array.slice(); // עותק מקורי (שטוח) לחישוב הגל בלי הצטברות

  // ---------- כניסה/יציאה: נקודת שער בקצה הפונה לבית (הצד הצפוני, cz+half) ----------
  const edgeZ = cz + halfD;
  const entryPos = new THREE.Vector3(cx, 0, edgeZ - Math.min(0.9, halfD * 0.5));
  const dockPos = new THREE.Vector3(cx, 0, edgeZ + cfg.deckPad * 0.55);
  const triggerPos = new THREE.Vector3(cx, 0, edgeZ);

  if (cfg.ladder) {
    const steel = new THREE.MeshStandardMaterial({ color: 0xd7dbe0, metalness: 0.9, roughness: 0.25 });
    const railGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.9, 10);
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, steel);
      rail.position.set(cx + s * 0.28, DECK_Y + 0.3, edgeZ - 0.05);
      rail.rotation.x = 0.15;
      poolGroup.add(rail);
    }
    for (let i = 0; i < 3; i++) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 8), steel);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(cx, FLOOR_Y * 0.15 - i * 0.28, edgeZ - 0.05 - i * 0.04);
      poolGroup.add(rung);
    }
  }

  if (cfg.loungers) {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xd7d2c4, roughness: 0.7 });
    const cushionMat = pbrMaterial('fabric_leather_01', { repeat: [1.2, 2.2], color: 0xe0e6d8 });
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 1.7), cushionMat);
      seat.position.set(0, 0.28, 0);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.6), cushionMat);
      back.position.set(0, 0.42, -0.75); back.rotation.x = -0.55;
      const legMat = frameMat;
      for (const [fx, fz] of [[-0.26, 0.75], [0.26, 0.75], [-0.26, -0.75], [0.26, -0.75]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 8), legMat);
        leg.position.set(fx, 0.13, fz);
        g.add(leg);
      }
      g.add(seat, back);
      g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.position.set(cx - halfW - cfg.deckPad * 0.55, 0, cz + s * (halfD * 0.55));
      g.rotation.y = Math.PI / 2;
      poolGroup.add(g);
    }
  }

  // ---------- תאורה תת-מימית (משלב 3 ואילך, נדלקת בלילה; באחוזה — צבעונית) ----------
  const underwaterLights = [];
  if (cfg.underwaterLights) {
    const palette = cfg.colorfulLights ? [0x8fe8ff, 0xff6fd8, 0xffe066, 0x7cff9e] : [0x8fe8ff];
    const corners = [[cx - halfW * 0.7, cz - halfD * 0.7], [cx + halfW * 0.7, cz - halfD * 0.7],
      [cx - halfW * 0.7, cz + halfD * 0.7], [cx + halfW * 0.7, cz + halfD * 0.7]];
    corners.forEach(([lx, lz], i) => {
      const col = palette[i % palette.length];
      const bulbMat = new THREE.MeshStandardMaterial({ color: 0x1a2a30, emissive: col, emissiveIntensity: 0 });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), bulbMat);
      bulb.position.set(lx, FLOOR_Y + 0.1, lz);
      poolGroup.add(bulb);
      const light = new THREE.PointLight(col, 0, 3.5, 2.0);
      light.position.set(lx, FLOOR_Y + 0.15, lz);
      poolGroup.add(light);
      underwaterLights.push({ light, mat: bulb.material });
    });
  }

  // ---------- שזלונגים + שמשיות (דק רחב, tier 3-4) ----------
  if (cfg.umbrellas) {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d4, metalness: 0.3, roughness: 0.5 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xd94a38, roughness: 0.8 });
    for (const s of [-1, 1]) {
      const px = cx - halfW - cfg.deckPad * 0.55, pz = cz + s * (halfD * 0.55) + 1.05;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.1, 10), poleMat);
      pole.position.set(px, 1.05, pz); pole.castShadow = true; poolGroup.add(pole);
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.5, 10), canopyMat);
      canopy.position.set(px, 2.15, pz); canopy.castShadow = true; poolGroup.add(canopy);
    }
  }

  // ---------- מפל קטן (אחוזת החלומות בלבד) — בקצה הדרומי, רחוק מהכניסה ----------
  let waterfallBase = null;
  if (cfg.waterfall) {
    const wfX = cx, wfZ = cz - halfD - 0.15;
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a8378, roughness: 0.9 });
    [[-0.65, 0.55, 0.55, 1.05, 0.65], [0, 0.75, 0.6, 1.4, 0.7], [0.65, 0.5, 0.5, 1.0, 0.62]].forEach(([dx, cy, sx, sy, sz]) => {
      const rock = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), rockMat);
      rock.position.set(wfX + dx, cy, wfZ); rock.rotation.y = dx * 0.25; rock.castShadow = true;
      poolGroup.add(rock);
    });
    const fallMat = new THREE.MeshStandardMaterial({
      color: 0xdcf6fb, transparent: true, opacity: 0.7, roughness: 0.25, metalness: 0,
      emissive: 0xbdeaf5, emissiveIntensity: 0.3, side: THREE.DoubleSide,
    });
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1.0), fallMat);
    fall.position.set(wfX, 0.55, wfZ + 0.32);
    poolGroup.add(fall);
    waterfallBase = new THREE.Vector3(wfX, 0, wfZ + 0.5);
  }

  // ---------- אינטראקטיב כניסה/יציאה (שחייה חופשית) ----------
  const interactables = [{
    id: 'pool_' + tier, type: 'pool',
    pos: triggerPos, radius: 1.35,
    entryPos, dockPos, entryYaw: Math.PI,
    swimBounds, waterY: WATER_Y,
    label: () => 'כניסה לבריכה',
  }];

  // ---------- אינטראקטיב שני — "אימון שחייה" (מיני-משחק, בכל בריכה בכל שלב) ----------
  // בקצה המזרחי (E נפרד מהכניסה החופשית שבצפון, ליד הבית) — כדי שהפרומפטים לא יתנגשו.
  const swimStX = cx + halfW * 0.72, swimStZ = cz;
  interactables.push({
    id: 'station_swim_' + tier, type: 'station', group: 'swim',
    pos: new THREE.Vector3(cx + halfW + cfg.deckPad * 0.5, 0, cz), radius: 1.15,
    standPos: new THREE.Vector3(swimStX, 0, swimStZ),
    faceYaw: -Math.PI / 2,
    takeableProps: [],
    waterY: WATER_Y,
    label: () => `${NEW_STATIONS.swim.exercise} — ${NEW_EQUIPMENT_LEVELS.swim[state.equipment.swim - 1]}`,
  });

  // ---------- אדוות (מאגר ממוחזר) ----------
  const rippleMat = new THREE.MeshBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0, side: THREE.DoubleSide });
  const ripples = [];
  for (let i = 0; i < RIPPLE_COUNT; i++) {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.19, 24), rippleMat.clone());
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    poolGroup.add(mesh);
    ripples.push({ mesh, life: 0 });
  }
  let rippleCursor = 0;
  function spawnRipple(pos, scale = 1) {
    const r = ripples[rippleCursor];
    rippleCursor = (rippleCursor + 1) % ripples.length;
    r.life = RIPPLE_DURATION;
    r.baseScale = scale;
    r.mesh.visible = true;
    r.mesh.position.set(pos.x, WATER_Y + 0.008, pos.z);
    r.mesh.scale.setScalar(0.3 * scale);
  }

  let clockT = 0;
  let waterfallTimer = 0.9;
  const poolApi = {
    colliders, interactables, swimBounds, waterY: WATER_Y, tier,
    spawnRipple,
    update(dt, playerPos, isNightK = 0) {
      clockT += dt;
      // --- גלי מים: הזזת ורטקסים בסינוס (מהמצב השטוח המקורי, בלי הצטברות) ---
      const posAttr = waterGeo.attributes.position;
      const arr = posAttr.array;
      const base = waterBasePos;
      for (let i = 0; i < arr.length; i += 3) {
        const x = base[i], y = base[i + 1];
        arr[i + 2] = Math.sin((x + clockT * 1.1) * 1.4) * 0.014 + Math.cos((y - clockT * 0.8) * 1.7) * 0.01;
      }
      posAttr.needsUpdate = true;
      // (בכוונה בלי computeVertexNormals() כל פריים — עם transparent+DoubleSide זה יצר
      // תבנית facets כהה לסירוגין; בגלים עדינים כאלה הנורמל המקורי (שטוח, פונה למעלה) מספיק)

      // --- אדוות ---
      for (const r of ripples) {
        if (r.life <= 0) continue;
        r.life -= dt;
        if (r.life <= 0) { r.mesh.visible = false; continue; }
        const t = 1 - r.life / RIPPLE_DURATION;
        const s = (0.3 + t * 2.2) * r.baseScale;
        r.mesh.scale.setScalar(s);
        r.mesh.material.opacity = (1 - t) * 0.55;
      }

      // --- תאורה תת-מימית לפי שעה ---
      for (const u of underwaterLights) {
        u.light.intensity += (isNightK * 1.6 - u.light.intensity) * Math.min(1, dt * 2);
        u.mat.emissiveIntensity = isNightK * 2.2;
      }

      // --- מפל: אדווה תקופתית בבסיס (אחוזת החלומות בלבד) ---
      if (waterfallBase) {
        waterfallTimer -= dt;
        if (waterfallTimer <= 0) { waterfallTimer = 0.9; spawnRipple(waterfallBase, 0.7); }
      }
    },
  };
  return poolApi;
}
