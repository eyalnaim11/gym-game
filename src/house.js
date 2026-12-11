// ===== בניית הבית כמבנה: קירות (עם צד חוץ), גג, דלת אמיתית, ריהוט, תחנות אימון =====
import * as THREE from 'three';
import { pbrMaterial } from './assets.js';
import { buildStation } from './equipment.js';
import { disposeSubtree } from './dispose.js';
import { STATIONS, EQUIPMENT_LEVELS, HOUSES, NEW_STATIONS, NEW_EQUIPMENT_LEVELS, PULLUP_BAR_HEIGHT } from './config.js';
import { state } from './state.js';

// פרמטרים לכל שלב בית
const TIERS = [
  { // 0 — דירה מוזנחת
    W: 7.4, D: 5.8, H: 2.6,
    floor: ['old_wood_floor', [3, 2.4]], wall: ['damaged_plaster', [3, 1.2]],
    wallTint: 0x9a9385, lightWarm: 0xffd9a8, lightPower: 22,
    windows: 1, winSize: [1.0, 0.9],
    roofColor: 0x6b4a3a,
  },
  { // 1 — בית שכונתי
    W: 10, D: 7, H: 2.8,
    floor: ['laminate_floor_02', [4, 2.8]], wall: ['grey_plaster', [4, 1.2]],
    wallTint: 0xcfc9bd, lightWarm: 0xffe7c4, lightPower: 40,
    windows: 2, winSize: [1.3, 1.1],
    roofColor: 0x5c5248,
  },
  { // 2 — בית מעוצב
    W: 13, D: 8.6, H: 3.1,
    floor: ['herringbone_parquet', [5, 3.4]], wall: ['painted_plaster_wall', [5, 1.3]],
    wallTint: 0xded6c8, lightWarm: 0xffedd2, lightPower: 60,
    windows: 3, winSize: [1.6, 1.4],
    roofColor: 0x46494f,
  },
  { // 3 — וילת יוקרה
    W: 17, D: 11, H: 3.8,
    floor: ['marble_01', [3.4, 2.2]], wall: ['painted_plaster_wall', [6, 1.6]],
    wallTint: 0xf2ecdd, lightWarm: 0xfff1da, lightPower: 90,
    windows: 4, winSize: [2.0, 1.9], floorShine: true,
    roofColor: 0x36383f, roofTrim: 0xd4a642,
  },
  { // 4 — אחוזת חלומות (מבנה רב-חדרי — נבנה ע"י buildEstate, לא ע"י המסלול הרגיל)
    W: 24, D: 16, H: 4.2,
    floor: ['marble_01', [4.8, 3.2]], wall: ['painted_plaster_wall', [7, 1.8]],
    wallTint: 0xf7f2e6, lightWarm: 0xfff3da, lightPower: 130,
    windows: 6, winSize: [2.2, 2.1], floorShine: true,
    roofColor: 0x2c2e34, roofTrim: 0xd4a642,
  },
];

// ---------- אחוזת החלומות: מפרט פריסת החדרים (קבוע גיאומטרי אחד, בשימוש גם ע"י buildEstate) ----------
// המבנה: אגף כושר נפרד (מערבי, פריסה מלאה על העומק) + אגף מגורים מזרחי המחולק
// לסלון (קרוב לדלת) וחדר שינה+מטבח (אחורה). כל הקירות הפנימיים נבנים באותה טכניקת
// "שני מקטעים עם רווח" שכבר משמשת לקיר הדלת הקדמית.
const ESTATE = {
  gymWallX: -2.5,       // קיר מפריד בין אגף הכושר לשאר הבית
  livingWallZ: 0,        // קיר מפריד בין הסלון (קרוב לדלת, Z חיובי) לחדר שינה/מטבח (Z שלילי)
  bedKitchenWallX: 4.75,  // קיר מפריד בין חדר השינה למטבח
  gymOpening: { z: 3, w: 1.6 },        // פתח מהכושר לסלון
  bedOpening: { x: 1, w: 1.6 },        // פתח מהסלון לחדר השינה
  kitchenOpening: { x: 8.5, w: 1.6 },  // פתח מהסלון למטבח
};

// ---------- טבלת פריסת רהיטים מפורשת לכל שלב בית ----------
// כל מיקום נבחר ידנית ונבדק (בסקריפט אימות חיצוני) שלא חופף לשום רהיט אחר,
// ושיש מעבר הליכה של לפחות 0.7מ' בין הרהיטים לקיר חדר הכושר (שמאל) ובין אשכולות הרהיטים.
const LIVING_LAYOUT = [
  { // tier 0 — דירה מוזנחת (W7.4 × D5.8)
    bed: { x: 3.1, z: -1.75 }, wardrobe: { x: 3.3, z: 0.1 },
    kitchen: { x: 1.4, z: 1.2 }, fridge: { x: -0.2, z: 1.2 },
    desk: { x: -0.8, z: -2.2 }, chairZOff: 1.05,
    box: { x: -1.9, z: -0.3 },
  },
  { // tier 1 — בית שכונתי (W10 × D7)
    bed: { x: 4.0, z: -2.3 }, wardrobe: { x: 4.5, z: 0.0 },
    kitchen: { x: 3.9, z: 1.8 }, fridge: { x: 1.9, z: 1.8 },
    desk: { x: -1.8, z: -2.8 }, chairZOff: 1.1,
    sofa: { x: -0.2, z: 2.95 },
  },
  { // tier 2 — בית מעוצב (W13 × D8.6)
    bed: { x: 5.3, z: -3.0 }, wardrobe: { x: 6.0, z: 0.0 },
    kitchen: { x: 5.0, z: 2.6 }, fridge: { x: 2.7, z: 2.6 },
    desk: { x: -2.8, z: -3.6 }, chairZOff: 1.15,
    sofa: { x: 0.0, z: 3.6 },
  },
  { // tier 3 — וילת יוקרה (W17 × D11)
    bed: { x: 7.0, z: -3.8 }, wardrobe: { x: 8.0, z: 0.0 },
    kitchen: { x: 6.5, z: 3.8 }, fridge: { x: 3.7, z: 3.8 },
    desk: { x: -3.5, z: -4.6 }, chairZOff: 1.3,
    sofa: { x: 0.5, z: 4.6 },
    columns: [[-1.36, -3.08], [-1.36, 3.08]],
  },
];

const WALL_T = 0.18;       // עובי קירות
const DOOR_W = 1.1;        // רוחב פתח הדלת
const DOOR_H = 2.05;       // גובה הדלת
const DOOR_OPEN_DIST = 1.6; // מרחק פתיחה אוטומטית

let houseGroup = null;

export function buildHouse(scene, tier) {
  // ניקוי בית קודם
  if (houseGroup) {
    scene.remove(houseGroup);
    disposeSubtree(houseGroup);
  }
  houseGroup = new THREE.Group();
  scene.add(houseGroup);

  const P = TIERS[tier];
  const { W, D, H } = P;
  const colliders = [];
  const furnitureColliders = [];
  const interactables = [];
  const wallMeshes = [];

  const addBox = (mesh, pad = 0.06, name = '?') => {
    const b = new THREE.Box3().setFromObject(mesh);
    const c = { minX: b.min.x - pad, maxX: b.max.x + pad, minZ: b.min.z - pad, maxZ: b.max.z + pad, name };
    colliders.push(c);
    return c;
  };

  // ---------- שלב 4 (אחוזת החלומות) — מבנה רב-חדרי שונה לגמרי, מטופל בנפרד ----------
  // כדי לא לסכן את הקוד המוכח של שלבים 0-3 (חדר אחד גדול, חצי-כושר/חצי-מגורים),
  // אחוזת החלומות נבנית ע"י פונקציה ייעודית שמחזירה את אותה צורת אובייקט בדיוק.
  if (tier === 4) {
    return buildEstate(P, colliders, furnitureColliders, interactables, wallMeshes, addBox);
  }

  // ---------- רצפה ----------
  const floorMat = pbrMaterial(P.floor[0], { repeat: P.floor[1] });
  if (P.floorShine) { floorMat.roughness = 0.42; floorMat.metalness = 0.06; }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  houseGroup.add(floor);

  // ---------- קירות: קופסאות עם צד פנימי (טקסטורת הבית) וצד חיצוני (טיח חוץ) ----------
  const wallMat = pbrMaterial(P.wall[0], { repeat: P.wall[1], color: P.wallTint });
  const extColor = new THREE.Color(P.wallTint).multiplyScalar(0.82);
  const extMat = new THREE.MeshStandardMaterial({ color: extColor, roughness: 0.88 });

  // סדר הפאות של BoxGeometry: [+x, -x, +y, -y, +z, -z]
  const doorX = W * 0.31;

  const mkWallBox = (w, d, x, z, matArr, name) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), matArr);
    mesh.position.set(x, H / 2, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    houseGroup.add(mesh);
    addBox(mesh, 0.02, name);
    wallMeshes.push(mesh);
    return mesh;
  };

  // אחורי — פנים פונה +Z
  mkWallBox(W, WALL_T, 0, -D / 2, [extMat, extMat, extMat, extMat, wallMat, extMat], 'wall-back');
  // שמאל (אזור כושר) — פנים פונה +X
  mkWallBox(WALL_T, D, -W / 2, 0, [wallMat, extMat, extMat, extMat, extMat, extMat], 'wall-left');
  // ימין (מגורים) — פנים פונה -X
  mkWallBox(WALL_T, D, W / 2, 0, [extMat, wallMat, extMat, extMat, extMat, extMat], 'wall-right');
  // קדמי — שני מקטעים משני צידי פתח הדלת, פנים פונה -Z
  const segLmax = doorX - DOOR_W / 2, segLmin = -W / 2;
  const segLlen = segLmax - segLmin, segLcx = (segLmin + segLmax) / 2;
  mkWallBox(segLlen, WALL_T, segLcx, D / 2, [extMat, extMat, extMat, extMat, extMat, wallMat], 'wall-front-l');
  const segRmin = doorX + DOOR_W / 2, segRmax = W / 2;
  const segRlen = segRmax - segRmin, segRcx = (segRmin + segRmax) / 2;
  mkWallBox(segRlen, WALL_T, segRcx, D / 2, [extMat, extMat, extMat, extMat, extMat, wallMat], 'wall-front-r');

  const ceilMat = new THREE.MeshStandardMaterial({ color: tier >= 2 ? 0xf0ece2 : 0xd8d2c4, roughness: 0.95 });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilMat);
  ceil.rotation.x = Math.PI / 2; ceil.position.y = H;
  houseGroup.add(ceil);

  // ---------- גג ----------
  buildRoof(P, W, D, H, tier);

  // ---------- דלת אמיתית — פותחת אוטומטית ----------
  const doorMat = new THREE.MeshStandardMaterial({ color: tier >= 2 ? 0x8a6a4a : 0x5d4a37, roughness: 0.7 });
  const doorPivot = new THREE.Group();
  doorPivot.position.set(segLmax, 0, D / 2);
  houseGroup.add(doorPivot);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W * 0.94, DOOR_H, 0.06), doorMat);
  doorLeaf.position.set(DOOR_W * 0.47, DOOR_H / 2, 0);
  doorLeaf.castShadow = true;
  doorPivot.add(doorLeaf);
  const doorState = { pivot: doorPivot, angle: 0, targetAngle: 0, pos: new THREE.Vector3(doorX, 0, D / 2 + 0.1) };

  // ---------- מנורת כניסה (חיצונית, נדלקת בלילה) ----------
  const entranceBulbMat = new THREE.MeshStandardMaterial({ color: 0x3a2f22, emissive: 0x000000, emissiveIntensity: 0 });
  const entranceBulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), entranceBulbMat);
  entranceBulb.position.set(doorX, H * 0.62, D / 2 + 0.16);
  houseGroup.add(entranceBulb);
  const entranceLight = new THREE.PointLight(0xffcf8a, 0, 5, 1.8);
  entranceLight.position.set(doorX, H * 0.62, D / 2 + 0.3);
  houseGroup.add(entranceLight);

  // ---------- חלונות (אשליית שמיים — חומר אחד משותף לכל החלונות, כך שאפשר להאיר בלילה בבת אחת) ----------
  const skyMat = new THREE.MeshStandardMaterial({ color: 0xcfe4ff, emissive: 0x000000, emissiveIntensity: 0, roughness: 1 });
  skyMat.color.multiplyScalar(1.6);
  const frameMat = new THREE.MeshStandardMaterial({ color: tier >= 2 ? 0xf5f2ea : 0x6b6459, roughness: 0.6 });
  const [ww, wh] = P.winSize;
  for (let i = 0; i < P.windows; i++) {
    const x = (i - (P.windows - 1) / 2) * (W / (P.windows + 0.4));
    const wg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.12, wh + 0.12, 0.07), frameMat);
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), skyMat);
    sky.position.z = 0.04;
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.05, wh, 0.08), frameMat);
    cross.position.z = 0.02;
    wg.add(frame, sky, cross);
    wg.position.set(x, H * 0.52, -D / 2 + WALL_T / 2 + 0.02);
    houseGroup.add(wg);
  }

  // ---------- תאורה פנימית (נשארת קבועה — לא תלויה ביום/לילה) ----------
  // הערה: לא AmbientLight — הוא לא נחסם ע"י קירות ומאיר גם את החוץ. משתמשים רק
  // בנקודות אור מקומיות (דועכות עם מרחק) כדי שהלילה בחוץ יישאר כהה באמת.
  const lamp = new THREE.PointLight(P.lightWarm, P.lightPower, 0, 1.9);
  lamp.position.set(0, H - 0.35, 0);
  houseGroup.add(lamp);
  if (tier >= 2) {
    const lamp2 = new THREE.PointLight(P.lightWarm, P.lightPower * 0.6, 0, 1.9);
    lamp2.position.set(-W * 0.3, H - 0.4, 0);
    const lamp3 = new THREE.PointLight(P.lightWarm, P.lightPower * 0.6, 0, 1.9);
    lamp3.position.set(W * 0.3, H - 0.4, 0);
    houseGroup.add(lamp2, lamp3);
  }

  // מנורת תקרה ויזואלית
  addCeilingLamp(tier, H, houseGroup);

  // ---------- אזור חדר כושר (צד שמאל) ----------
  const gymX = -W * 0.3;
  if (tier >= 1) {
    const rubW = W * 0.42, rubD = D * 0.82;
    const rub = new THREE.Mesh(new THREE.PlaneGeometry(rubW, rubD),
      pbrMaterial('rubber_tiles', { repeat: [rubW / 1.4, rubD / 1.4], color: tier === 3 ? 0x777777 : 0xffffff }));
    rub.rotation.x = -Math.PI / 2; rub.position.set(gymX, 0.012, 0); rub.receiveShadow = true;
    houseGroup.add(rub);
  }

  // 4 תחנות לאורך הקיר השמאלי
  const stationOrder = ['chest', 'legs', 'arms', 'core'];
  stationOrder.forEach((grp, i) => {
    const z = (i - 1.5) * (D / 3.8);
    const st = buildStation(grp, state.equipment[grp]);
    st.position.set(-W / 2 + 1.1, 0, z);
    st.rotation.y = Math.PI / 2;
    houseGroup.add(st);
    addBox(st, 0.1, 'station_' + grp);
    let standPos;
    if (grp === 'chest') standPos = new THREE.Vector3(-W / 2 + 1.72, 0, z);
    else if (grp === 'core') standPos = new THREE.Vector3(-W / 2 + 1.35, 0, z);
    else standPos = new THREE.Vector3(-W / 2 + 2.0, 0, z);
    interactables.push({
      id: 'station_' + grp, type: 'station', group: grp,
      pos: new THREE.Vector3(-W / 2 + 2.25, 0, z),
      radius: 1.15,
      standPos,
      faceYaw: Math.PI / 2,
      takeableProps: st.userData.takeableProps || [],
      label: () => `${STATIONS[grp].exercise} — ${EQUIPMENT_LEVELS[grp][state.equipment[grp] - 1]}`,
    });
  });

  // מראה בקיר הכושר (משלב 2)
  if (tier >= 2) {
    const mirrorMat = new THREE.MeshStandardMaterial({ color: 0x9fc2dd, metalness: 1, roughness: 0.05 });
    mirrorMat.envMapIntensity = 0.55;
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(D * 0.6, H * 0.62), mirrorMat);
    mirror.position.set(-W / 2 + 0.03 + WALL_T / 2, H * 0.42, 0);
    mirror.rotation.y = Math.PI / 2;
    const mFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, H * 0.66, D * 0.63),
      new THREE.MeshStandardMaterial({ color: tier === 3 ? 0xd4a642 : 0x2b2e33, metalness: 0.9, roughness: 0.3 }));
    mFrame.position.set(-W / 2 + 0.015 + WALL_T / 2, H * 0.42, 0);
    houseGroup.add(mFrame, mirror);
  }

  // ---------- אזור מגורים (צד ימין) ----------
  buildLiving(tier, P, colliders, furnitureColliders, interactables, addBox, houseGroup);

  checkFurnitureOverlaps(furnitureColliders, tier);

  const spawn = new THREE.Vector3(doorX, 0, D / 2 - 1.6);
  const houseRect = { minX: -W / 2, maxX: W / 2, minZ: -D / 2, maxZ: D / 2 };

  return {
    colliders, interactables, spawn, tier, roomSize: { W, D, H },
    houseRect, wallMeshes,
    doorPos: new THREE.Vector3(doorX, 0, D / 2),
    windowMat: skyMat,
    entranceLight, entranceBulbMat,
    door: {
      state: doorState,
      update(dt, playerPos) {
        if (!playerPos) return;
        const dx = playerPos.x - doorState.pos.x, dz = playerPos.z - doorState.pos.z;
        const dist = Math.hypot(dx, dz);
        doorState.targetAngle = dist < DOOR_OPEN_DIST ? -1.9 : 0;
        const k = Math.min(1, dt * 4.5);
        doorState.angle += (doorState.targetAngle - doorState.angle) * k;
        doorPivot.rotation.y = doorState.angle;
      },
    },
  };
}

// ---------- גג ----------
function buildRoof(P, W, D, H, tier) {
  const overhang = 0.4, roofT = 0.12;
  const roofMat = new THREE.MeshStandardMaterial({ color: P.roofColor, roughness: 0.75 });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W + overhang * 2, roofT, D + overhang * 2), roofMat);
  roof.position.set(0, H + roofT / 2 + 0.02, 0);
  roof.castShadow = true; roof.receiveShadow = true;
  houseGroup.add(roof);

  const lipH = 0.16, lipT = 0.09;
  const lipMat = new THREE.MeshStandardMaterial({ color: P.roofTrim || (new THREE.Color(P.roofColor).multiplyScalar(0.7)), metalness: P.roofTrim ? 0.7 : 0, roughness: P.roofTrim ? 0.3 : 0.8 });
  const lipY = H + roofT + lipH / 2 + 0.02;
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(W + overhang * 2, lipH, lipT), lipMat);
  frontLip.position.set(0, lipY, D / 2 + overhang - lipT / 2);
  const backLip = frontLip.clone(); backLip.position.z = -D / 2 - overhang + lipT / 2;
  const leftLip = new THREE.Mesh(new THREE.BoxGeometry(lipT, lipH, D + overhang * 2), lipMat);
  leftLip.position.set(-W / 2 - overhang + lipT / 2, lipY, 0);
  const rightLip = leftLip.clone(); rightLip.position.x = W / 2 + overhang - lipT / 2;
  houseGroup.add(frontLip, backLip, leftLip, rightLip);
}

// ---------- בדיקת פיתוח: חפיפות AABB בין רהיטי אזור המגורים ----------
function checkFurnitureOverlaps(furnitureColliders, tier) {
  let bad = 0;
  for (let i = 0; i < furnitureColliders.length; i++) {
    for (let j = i + 1; j < furnitureColliders.length; j++) {
      const a = furnitureColliders[i], b = furnitureColliders[j];
      const overlapX = a.minX < b.maxX && a.maxX > b.minX;
      const overlapZ = a.minZ < b.maxZ && a.maxZ > b.minZ;
      if (overlapX && overlapZ) {
        bad++;
        console.warn(`[בית שלב ${tier}] חפיפת רהיטים: "${a.name}" ↔ "${b.name}"`);
      }
    }
  }
  if (bad === 0) console.log(`[בית שלב ${tier}] בדיקת חפיפות רהיטים: תקין (0 אזהרות)`);
}

// ---------- מנורות תקרה ----------
function addCeilingLamp(tier, H, houseGroup) {
  const g = new THREE.Group();
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff2d0, emissive: 0xffdf9e, emissiveIntensity: 3 });
  if (tier === 0) {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5), new THREE.MeshStandardMaterial({ color: 0x222 }));
    wire.position.y = H - 0.25;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), bulbMat);
    bulb.position.y = H - 0.52;
    g.add(wire, bulb);
  } else if (tier < 3) {
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.22, 24),
      new THREE.MeshStandardMaterial({ color: tier === 2 ? 0xf0e8d8 : 0xd8d0c0, roughness: 0.6 }));
    shade.position.y = H - 0.28;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), bulbMat);
    bulb.position.y = H - 0.36;
    g.add(shade, bulb);
  } else {
    const gold = new THREE.MeshStandardMaterial({ color: 0xd4a642, metalness: 1, roughness: 0.25 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 10, 40), gold);
    ring.rotation.x = Math.PI / 2; ring.position.y = H - 0.55;
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 10, 32), gold);
    ring2.rotation.x = Math.PI / 2; ring2.position.y = H - 0.35;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5), gold);
    stem.position.y = H - 0.25;
    g.add(ring, ring2, stem);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), bulbMat);
      bulb.position.set(Math.cos(a) * 0.55, H - 0.62, Math.sin(a) * 0.55);
      g.add(bulb);
    }
  }
  houseGroup.add(g);
}

// ---------- ריהוט אזור מגורים ----------
function buildLiving(tier, P, colliders, furnitureColliders, interactables, addBox, houseGroup) {
  const { W, D, H } = P;
  const L = LIVING_LAYOUT[tier];
  const woodMat = new THREE.MeshStandardMaterial({ color: tier >= 2 ? 0x6e523a : 0x5a4632, roughness: 0.65 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xeceae4, roughness: 0.4 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.9, roughness: 0.3 });

  const box = (w, h, d, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.castShadow = true; m.receiveShadow = true;
    houseGroup.add(m); return m;
  };
  const addFurn = (mesh, pad, name) => furnitureColliders.push(addBox(mesh, pad, name));

  // --- מיטה ---
  const bedX = L.bed.x, bedZ = L.bed.z;
  if (tier === 0) {
    const mattress = box(1.05, 0.16, 1.95, new THREE.MeshStandardMaterial({ color: 0x8b8578, roughness: 1 }));
    mattress.position.set(bedX, 0.08, bedZ);
    const pillow = box(0.6, 0.1, 0.35, whiteMat); pillow.position.set(bedX, 0.2, bedZ - 0.7);
    const blanket = box(1.0, 0.05, 1.0, new THREE.MeshStandardMaterial({ color: 0x4d5a66, roughness: 1 }));
    blanket.position.set(bedX, 0.18, bedZ + 0.35);
    addFurn(mattress, 0.06, 'bed');
  } else {
    const frame = box(1.5, 0.32, 2.15, woodMat); frame.position.set(bedX, 0.16, bedZ);
    const mattress = box(1.4, 0.2, 2.0, whiteMat); mattress.position.set(bedX, 0.4, bedZ);
    const head = box(1.5, 0.8, 0.09, woodMat); head.position.set(bedX, 0.55, bedZ - 1.06);
    const pillow = box(0.65, 0.12, 0.4, whiteMat); pillow.position.set(bedX, 0.55, bedZ - 0.7);
    const blanketCol = tier === 3 ? 0x8a7040 : (tier === 2 ? 0x3d6ea5 : 0x6b7a88);
    const blanket = box(1.42, 0.07, 1.15, new THREE.MeshStandardMaterial({ color: blanketCol, roughness: 0.9 }));
    blanket.position.set(bedX, 0.53, bedZ + 0.4);
    addFurn(frame, 0.06, 'bed');
  }

  // --- ארון בגדים ---
  const wardX = L.wardrobe.x, wardZ = L.wardrobe.z;
  const ward = box(0.62, tier === 0 ? 1.7 : 2.05, 1.05, tier === 3 ? whiteMat : woodMat);
  ward.position.set(wardX, (tier === 0 ? 1.7 : 2.05) / 2, wardZ);
  const handle1 = box(0.03, 0.25, 0.03, steelMat); handle1.position.set(wardX - 0.33, 1.1, wardZ - 0.15);
  const handle2 = box(0.03, 0.25, 0.03, steelMat); handle2.position.set(wardX - 0.33, 1.1, wardZ + 0.15);
  addFurn(ward, 0.06, 'wardrobe');
  interactables.push({
    id: 'wardrobe', type: 'wardrobe',
    pos: new THREE.Vector3(wardX - 0.75, 0, wardZ), radius: 1.0,
    label: () => 'ארון בגדים',
  });

  // --- מטבח ---
  const kitX = L.kitchen.x, kitZ = L.kitchen.z, fridgeX = L.fridge.x;
  const counterMat = tier === 3 ? new THREE.MeshStandardMaterial({ color: 0xdcd6c8, roughness: 0.15 }) : (tier >= 1 ? whiteMat : woodMat);
  const counter = box(2.0, 0.92, 0.62, counterMat); counter.position.set(kitX, 0.46, kitZ);
  const counterTop = box(2.04, 0.04, 0.66, tier >= 2 ? darkMat : counterMat); counterTop.position.set(kitX, 0.94, kitZ);
  const fridge = box(0.68, tier === 0 ? 1.1 : 1.85, 0.66, tier >= 2 ? steelMat : whiteMat);
  fridge.position.set(fridgeX, (tier === 0 ? 1.1 : 1.85) / 2, kitZ);
  const blender = box(0.14, 0.3, 0.14, darkMat); blender.position.set(kitX + 0.5, 1.11, kitZ);
  addFurn(counter, 0.06, 'kitchen-counter'); addFurn(fridge, 0.06, 'kitchen-fridge');
  interactables.push({
    id: 'kitchen', type: 'kitchen',
    pos: new THREE.Vector3(kitX, 0, kitZ - 0.85), radius: 1.1,
    label: () => 'מטבח — אוכל ואנרגיה',
  });

  // --- שולחן מחשב + לפטופ — חנות בתים ---
  const deskX = L.desk.x, deskZ = L.desk.z;
  const chairZ = deskZ + L.chairZOff;
  const desk = box(0.6, 0.06, 1.2, woodMat); desk.position.set(deskX, 0.74, deskZ);
  for (const [dx, dz] of [[-0.25, -0.55], [-0.25, 0.55], [0.25, -0.55], [0.25, 0.55]]) {
    const leg = box(0.05, 0.72, 0.05, darkMat); leg.position.set(deskX + dx, 0.36, deskZ + dz);
  }
  const lapBase = box(0.3, 0.02, 0.22, darkMat); lapBase.position.set(deskX, 0.78, deskZ);
  const lapScreen = box(0.3, 0.2, 0.015, darkMat); lapScreen.position.set(deskX + 0.13, 0.87, deskZ); lapScreen.rotation.z = -0.35;
  const screenGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x88bbff, emissive: 0x5588ff, emissiveIntensity: 1.5 }));
  screenGlow.position.set(deskX + 0.115, 0.87, deskZ); screenGlow.rotation.y = -Math.PI / 2; screenGlow.rotation.z = 0; screenGlow.rotateOnAxis(new THREE.Vector3(0, 0, 1), 0);
  houseGroup.add(screenGlow);
  const chair = box(0.42, 0.45, 0.42, darkMat); chair.position.set(deskX, 0.225, chairZ);
  addFurn(desk, 0.06, 'desk'); addFurn(chair, 0.06, 'desk-chair');
  interactables.push({
    id: 'laptop', type: 'laptop',
    pos: new THREE.Vector3(deskX, 0, deskZ + 0.75), radius: 1.0,
    label: () => 'מחשב — קניית בית',
  });

  // --- סלון (משלב 1) ---
  if (tier >= 1) {
    const sofaCol = tier === 3 ? 0xc9b689 : (tier === 2 ? 0x4a5d52 : 0x5d6b82);
    const sofaMat = new THREE.MeshStandardMaterial({ color: sofaCol, roughness: 0.9 });
    const sofaX = L.sofa.x, sofaZ = L.sofa.z;
    const seat = box(2.0, 0.42, 0.85, sofaMat); seat.position.set(sofaX, 0.21, sofaZ);
    const back = box(2.0, 0.55, 0.22, sofaMat); back.position.set(sofaX, 0.65, sofaZ + 0.32);
    for (const s of [-1, 1]) {
      const arm = box(0.22, 0.55, 0.85, sofaMat); arm.position.set(sofaX + s * 1.0, 0.3, sofaZ);
    }
    addFurn(seat, 0.06, 'sofa');
    const tv = box(1.7, 0.95, 0.06, darkMat); tv.position.set(sofaX, 1.5, -D / 2 + WALL_T + 0.08);
    const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x101418, roughness: 0.05, metalness: 0.6 }));
    tvScreen.position.set(sofaX, 1.5, -D / 2 + WALL_T + 0.115);
    houseGroup.add(tvScreen);
    const tvStand = box(1.9, 0.4, 0.45, woodMat); tvStand.position.set(sofaX, 0.2, -D / 2 + WALL_T + 0.35);
    addFurn(tvStand, 0.06, 'tv-stand');
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.25, 32),
      new THREE.MeshStandardMaterial({ color: tier === 3 ? 0xbfae8e : 0x7d8794, roughness: 1 }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(sofaX, 0.011, sofaZ - 1.8);
    rug.receiveShadow = true;
    houseGroup.add(rug);
  }

  // --- צמחים ותמונות (משלב 2) ---
  if (tier >= 2) {
    const potMat = new THREE.MeshStandardMaterial({ color: 0xb0855e, roughness: 0.8 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7043, roughness: 0.9 });
    for (const [px, pz] of [[W / 2 - 0.5, 2.0], [W / 2 - 0.5, -1.2]]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.3, 14), potMat);
      pot.position.set(px, 0.15, pz); pot.castShadow = true;
      houseGroup.add(pot);
      for (let i = 0; i < 5; i++) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.7, 6), leafMat);
        const a = (i / 5) * Math.PI * 2;
        leaf.position.set(px + Math.cos(a) * 0.08, 0.6, pz + Math.sin(a) * 0.08);
        leaf.rotation.set(Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35);
        leaf.castShadow = true;
        houseGroup.add(leaf);
      }
    }
    const artCols = [0xc96f4a, 0x4a7dc9, 0xd9b64a];
    artCols.forEach((c, i) => {
      const frame = box(0.62, 0.82, 0.04, tier === 3 ? new THREE.MeshStandardMaterial({ color: 0xd4a642, metalness: 1, roughness: 0.3 }) : darkMat);
      frame.position.set(-W * 0.1 + i * 1.0, 1.7, D / 2 - WALL_T - 0.04);
      const art = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7),
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
      art.position.set(-W * 0.1 + i * 1.0, 1.7, D / 2 - WALL_T - 0.065);
      art.rotation.y = Math.PI;
      houseGroup.add(art);
    });
  }

  // --- עמודי שיש בוילה ---
  if (tier === 3) {
    const colMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.25 });
    L.columns.forEach(([cx, cz], i) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, H, 20), colMat);
      col.position.set(cx, H / 2, cz); col.castShadow = true;
      houseGroup.add(col);
      const capT = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.62), colMat);
      capT.position.set(cx, H - 0.05, cz);
      const capB = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.62), colMat);
      capB.position.set(cx, 0.05, cz);
      houseGroup.add(capT, capB);
      const c = { minX: cx - 0.3, maxX: cx + 0.3, minZ: cz - 0.3, maxZ: cz + 0.3, name: 'column-' + (i + 1) };
      colliders.push(c); furnitureColliders.push(c);
    });
  }

  // --- ארגזים בדירה המוזנחת ---
  if (tier === 0) {
    const cardMat = new THREE.MeshStandardMaterial({ color: 0x9a7b52, roughness: 1 });
    const c1 = box(0.5, 0.4, 0.5, cardMat); c1.position.set(L.box.x, 0.2, L.box.z);
    const c2 = box(0.42, 0.35, 0.42, cardMat); c2.position.set(L.box.x + 0.15, 0.58, L.box.z - 0.05); c2.rotation.y = 0.4;
    addFurn(c1, 0.06, 'boxes');
  }
}

// ==================== אחוזת החלומות (שלב 4) — מבנה רב-חדרי ====================
// שונה מהותית משלבים 0-3: במקום חדר אחד גדול (חצי-כושר/חצי-מגורים), יש כאן אגף
// כושר נפרד וסלון/חדר שינה/מטבח כחדרים אמיתיים עם קירות פנימיים ופתחים רחבים.
// כל הקירות (חוץ ופנים) נבנים באותה טכניקת "קופסה + מקטעים עם רווח" שכבר מוכחת
// (פתח הדלת הקדמית של שלבים 0-3), כדי לא להמציא מנגנון קולידר חדש.

function buildEstate(P, colliders, furnitureColliders, interactables, wallMeshes, addBox) {
  const { W, D, H } = P;
  const { gymWallX, livingWallZ, bedKitchenWallX, gymOpening, bedOpening, kitchenOpening } = ESTATE;

  // מרכזי החדרים (משמשים לתאורה, ריהוט ותחנות)
  const gymCX = -W / 2 + (gymWallX - (-W / 2)) / 2;
  const livingCX = gymWallX + (W / 2 - gymWallX) / 2, livingCZ = livingWallZ + (D / 2 - livingWallZ) / 2;
  const bedCX = gymWallX + (bedKitchenWallX - gymWallX) / 2, bedCZ = -D / 2 + (livingWallZ - (-D / 2)) / 2;
  const kitCX = bedKitchenWallX + (W / 2 - bedKitchenWallX) / 2, kitCZ = bedCZ;

  // ---------- רצפה + תקרה ----------
  const floorMat = pbrMaterial(P.floor[0], { repeat: P.floor[1] });
  floorMat.roughness = 0.4; floorMat.metalness = 0.07;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  houseGroup.add(floor);
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0xf5f1e6, roughness: 0.95 });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilMat);
  ceil.rotation.x = Math.PI / 2; ceil.position.y = H;
  houseGroup.add(ceil);

  // ---------- קירות חוץ (זהה בטכניקה לשלבים 0-3) ----------
  const wallMat = pbrMaterial(P.wall[0], { repeat: P.wall[1], color: P.wallTint });
  const extColor = new THREE.Color(P.wallTint).multiplyScalar(0.82);
  const extMat = new THREE.MeshStandardMaterial({ color: extColor, roughness: 0.88 });
  const inMat = new THREE.MeshStandardMaterial({ color: P.wallTint, roughness: 0.55 }); // קירות פנימיים — אותו גוון משני הצדדים

  const doorX = W * 0.31;

  const mkWallBox = (w, d, x, z, mat, name) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), mat);
    mesh.position.set(x, H / 2, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    houseGroup.add(mesh);
    addBox(mesh, 0.02, name);
    wallMeshes.push(mesh);
    return mesh;
  };

  mkWallBox(W, WALL_T, 0, -D / 2, [extMat, extMat, extMat, extMat, wallMat, extMat], 'wall-back');
  mkWallBox(WALL_T, D, -W / 2, 0, [wallMat, extMat, extMat, extMat, extMat, extMat], 'wall-left');
  mkWallBox(WALL_T, D, W / 2, 0, [extMat, wallMat, extMat, extMat, extMat, extMat], 'wall-right');
  const segLmax = doorX - DOOR_W / 2, segLmin = -W / 2;
  const segLlen = segLmax - segLmin, segLcx = (segLmin + segLmax) / 2;
  mkWallBox(segLlen, WALL_T, segLcx, D / 2, [extMat, extMat, extMat, extMat, extMat, wallMat], 'wall-front-l');
  const segRmin = doorX + DOOR_W / 2, segRmax = W / 2;
  const segRlen = segRmax - segRmin, segRcx = (segRmin + segRmax) / 2;
  mkWallBox(segRlen, WALL_T, segRcx, D / 2, [extMat, extMat, extMat, extMat, extMat, wallMat], 'wall-front-r');

  // ---------- קירות פנימיים — אותה טכניקת "מקטעים עם רווח" של פתח הדלת ----------
  // 1) בין אגף הכושר לשאר הבית — פתח אחד לכיוון הסלון
  const gA1 = gymOpening.z - gymOpening.w / 2, gB0 = gymOpening.z + gymOpening.w / 2;
  mkWallBox(WALL_T, gA1 - (-D / 2), gymWallX, (-D / 2 + gA1) / 2, inMat, 'wall-gym-a');
  mkWallBox(WALL_T, D / 2 - gB0, gymWallX, (gB0 + D / 2) / 2, inMat, 'wall-gym-b');

  // 2) בין הסלון לחדר השינה/מטבח — שני פתחים (אחד לכל חדר)
  const b0 = bedOpening.x - bedOpening.w / 2, b1 = bedOpening.x + bedOpening.w / 2;
  const k0 = kitchenOpening.x - kitchenOpening.w / 2, k1 = kitchenOpening.x + kitchenOpening.w / 2;
  mkWallBox(b0 - gymWallX, WALL_T, (gymWallX + b0) / 2, livingWallZ, inMat, 'wall-living-a');
  mkWallBox(k0 - b1, WALL_T, (b1 + k0) / 2, livingWallZ, inMat, 'wall-living-b');
  mkWallBox(W / 2 - k1, WALL_T, (k1 + W / 2) / 2, livingWallZ, inMat, 'wall-living-c');

  // 3) בין חדר השינה למטבח — קיר מלא (שני החדרים ניגשים דרך הסלון, לא זה מזה)
  mkWallBox(WALL_T, livingWallZ - (-D / 2), bedKitchenWallX, (-D / 2 + livingWallZ) / 2, inMat, 'wall-bedkitchen');

  // ---------- גג ----------
  buildRoof(P, W, D, H, 4);

  // ---------- דלת אמיתית ----------
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.7 });
  const doorPivot = new THREE.Group();
  doorPivot.position.set(segLmax, 0, D / 2);
  houseGroup.add(doorPivot);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W * 0.94, DOOR_H, 0.06), doorMat);
  doorLeaf.position.set(DOOR_W * 0.47, DOOR_H / 2, 0);
  doorLeaf.castShadow = true;
  doorPivot.add(doorLeaf);
  const doorState = { pivot: doorPivot, angle: 0, targetAngle: 0, pos: new THREE.Vector3(doorX, 0, D / 2 + 0.1) };

  // ---------- מנורת כניסה ----------
  const entranceBulbMat = new THREE.MeshStandardMaterial({ color: 0x3a2f22, emissive: 0x000000, emissiveIntensity: 0 });
  const entranceBulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), entranceBulbMat);
  entranceBulb.position.set(doorX, H * 0.55, D / 2 + 0.16);
  houseGroup.add(entranceBulb);
  const entranceLight = new THREE.PointLight(0xffcf8a, 0, 6, 1.8);
  entranceLight.position.set(doorX, H * 0.55, D / 2 + 0.3);
  houseGroup.add(entranceLight);

  // ---------- חלונות ענק ----------
  const skyMat = new THREE.MeshStandardMaterial({ color: 0xcfe4ff, emissive: 0x000000, emissiveIntensity: 0, roughness: 1 });
  skyMat.color.multiplyScalar(1.6);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.6 });
  const [ww, wh] = P.winSize;
  for (let i = 0; i < P.windows; i++) {
    const x = (i - (P.windows - 1) / 2) * (W / (P.windows + 0.4));
    const wg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.12, wh + 0.12, 0.07), frameMat);
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), skyMat);
    sky.position.z = 0.04;
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.05, wh, 0.08), frameMat);
    cross.position.z = 0.02;
    const cross2 = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.05, 0.08), frameMat);
    cross2.position.z = 0.02;
    wg.add(frame, sky, cross, cross2);
    wg.position.set(x, H * 0.5, -D / 2 + WALL_T / 2 + 0.02);
    houseGroup.add(wg);
  }

  // ---------- תאורה — נקודת אור אחת/שתיים לכל חדר ----------
  const mkLamp = (x, z, mult) => {
    const l = new THREE.PointLight(P.lightWarm, P.lightPower * mult, 0, 1.9);
    l.position.set(x, H - 0.4, z);
    houseGroup.add(l);
  };
  mkLamp(livingCX, livingCZ, 1.0);
  mkLamp(gymCX, D * 0.28, 0.55); mkLamp(gymCX, -D * 0.28, 0.55);
  mkLamp(bedCX, bedCZ, 0.65);
  mkLamp(kitCX, kitCZ, 0.65);

  // נברשות זהב בסלון/חדר שינה/מטבח + מנורות תלייה תעשייתיות בחדר הכושר
  estateChandelier(livingCX, livingCZ, H, 0.65);
  estateChandelier(bedCX, bedCZ, H, 0.42);
  estateChandelier(kitCX, kitCZ, H, 0.42);
  estatePendant(gymCX, D * 0.28, H); estatePendant(gymCX, -D * 0.28, H);

  // ---------- אגף הכושר ----------
  const gymRoomW = gymWallX - (-W / 2);
  const rub = new THREE.Mesh(new THREE.PlaneGeometry(gymRoomW - 0.6, D - 0.9),
    pbrMaterial('rubber_tiles', { repeat: [6, 12], color: 0x777777 }));
  rub.rotation.x = -Math.PI / 2; rub.position.set(gymCX, 0.012, 0); rub.receiveShadow = true;
  houseGroup.add(rub);

  // 7 תחנות (4 קיימות + 3 חדשות) לאורך הקיר המערבי (החיצוני) של אגף הכושר,
  // ברווחים שווים לכל אורך העומק המלא (16מ') — הרבה יותר מקום מבשלבים קודמים.
  const stationOrder = ['chest', 'legs', 'arms', 'core', 'pullup', 'bag', 'treadmill'];
  const N = stationOrder.length;
  const zSpan = D - 3.0;
  stationOrder.forEach((grp, i) => {
    const z = (i - (N - 1) / 2) * (zSpan / (N - 1));
    const st = buildStation(grp, state.equipment[grp]);
    st.position.set(-W / 2 + 1.1, 0, z);
    st.rotation.y = Math.PI / 2;
    houseGroup.add(st);
    addBox(st, 0.1, 'station_' + grp);

    const isNew = !!NEW_STATIONS[grp];
    const label = () => isNew
      ? `${NEW_STATIONS[grp].exercise} — ${NEW_EQUIPMENT_LEVELS[grp][state.equipment[grp] - 1]}`
      : `${STATIONS[grp].exercise} — ${EQUIPMENT_LEVELS[grp][state.equipment[grp] - 1]}`;

    let standPos; let faceYaw = Math.PI / 2; const extra = {};
    if (grp === 'chest') standPos = new THREE.Vector3(-W / 2 + 1.72, 0, z);
    else if (grp === 'core') standPos = new THREE.Vector3(-W / 2 + 1.35, 0, z);
    else if (grp === 'treadmill') standPos = new THREE.Vector3(-W / 2 + 1.1, 0, z); // עומדים ממש על החגורה
    else if (grp === 'pullup') {
      standPos = new THREE.Vector3(-W / 2 + 1.4, 0, z);
      const barPos = new THREE.Vector3(0, PULLUP_BAR_HEIGHT, 0);
      st.updateMatrixWorld(true);
      st.localToWorld(barPos);
      extra.barPos = barPos;
    } else if (grp === 'bag') {
      // השק תלוי בדיוק על מיקום התחנה (הקיר) — כדי שהאגרוף יגיע אליו השחקן חייב לעמוד
      // *קרוב* אליו ולהיות פונה *לעברו* (לכיוון הקיר), לא לתוך החדר כמו שאר התחנות.
      standPos = new THREE.Vector3(-W / 2 + 1.55, 0, z);
      faceYaw = -Math.PI / 2;
      extra.bagRef = st.userData.bagGroup || null;
    } else standPos = new THREE.Vector3(-W / 2 + 2.0, 0, z); // arms/legs

    interactables.push({
      id: 'station_' + grp, type: 'station', group: grp,
      pos: new THREE.Vector3(-W / 2 + 2.25, 0, z),
      radius: 1.15,
      standPos,
      faceYaw,
      takeableProps: st.userData.takeableProps || [],
      label,
      ...extra,
    });
  });

  // מראה על הקיר המזרחי (הפנימי) של אגף הכושר, פונה חזרה אל תוך החדר
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0x9fc2dd, metalness: 1, roughness: 0.05 });
  mirrorMat.envMapIntensity = 0.55;
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(D * 0.42, H * 0.55), mirrorMat);
  mirror.position.set(gymWallX - 0.03 - WALL_T / 2, H * 0.4, -D * 0.22);
  mirror.rotation.y = -Math.PI / 2;
  const mFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, H * 0.59, D * 0.45),
    new THREE.MeshStandardMaterial({ color: 0xd4a642, metalness: 0.9, roughness: 0.3 }));
  mFrame.position.set(gymWallX - 0.015 - WALL_T / 2, H * 0.4, -D * 0.22);
  houseGroup.add(mFrame, mirror);

  // ---------- חדרי המגורים (סלון/חדר שינה/מטבח) ----------
  buildEstateRooms(colliders, furnitureColliders, interactables, addBox, { gymWallX, livingWallZ, bedKitchenWallX, W, D, H });

  checkFurnitureOverlaps(furnitureColliders, 4);

  const spawn = new THREE.Vector3(doorX, 0, D / 2 - 1.8);
  const houseRect = { minX: -W / 2, maxX: W / 2, minZ: -D / 2, maxZ: D / 2 };

  return {
    colliders, interactables, spawn, tier: 4, roomSize: { W, D, H },
    houseRect, wallMeshes,
    doorPos: new THREE.Vector3(doorX, 0, D / 2),
    windowMat: skyMat,
    entranceLight, entranceBulbMat,
    door: {
      state: doorState,
      update(dt, playerPos) {
        if (!playerPos) return;
        const dx = playerPos.x - doorState.pos.x, dz = playerPos.z - doorState.pos.z;
        const dist = Math.hypot(dx, dz);
        doorState.targetAngle = dist < DOOR_OPEN_DIST ? -1.9 : 0;
        const k = Math.min(1, dt * 4.5);
        doorState.angle += (doorState.targetAngle - doorState.angle) * k;
        doorPivot.rotation.y = doorState.angle;
      },
    },
  };
}

// ---------- נברשת זהב (בכל חדר עשיר של האחוזה) ----------
function estateChandelier(x, z, H, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const gold = new THREE.MeshStandardMaterial({ color: 0xd4a642, metalness: 1, roughness: 0.25 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff2d0, emissive: 0xffdf9e, emissiveIntensity: 3 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55 * scale, 0.035, 10, 40), gold);
  ring.rotation.x = Math.PI / 2; ring.position.y = H - 0.55; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.32 * scale, 0.03, 10, 32), gold);
  ring2.rotation.x = Math.PI / 2; ring2.position.y = H - 0.35; g.add(ring2);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5), gold);
  stem.position.y = H - 0.25; g.add(stem);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), bulbMat);
    bulb.position.set(Math.cos(a) * 0.55 * scale, H - 0.62, Math.sin(a) * 0.55 * scale);
    g.add(bulb);
  }
  houseGroup.add(g);
}

// ---------- מנורת תלייה תעשייתית (אגף הכושר) ----------
function estatePendant(x, z, H) {
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.6), new THREE.MeshStandardMaterial({ color: 0x222 }));
  wire.position.set(x, H - 0.3, z);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.18, 20),
    new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.5, metalness: 0.4 }));
  shade.position.set(x, H - 0.62, z);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfff2d0, emissive: 0xffdf9e, emissiveIntensity: 2.6 }));
  bulb.position.set(x, H - 0.68, z);
  houseGroup.add(wire, shade, bulb);
}

// ---------- ריהוט: סלון / חדר שינה / מטבח (אחוזת החלומות) ----------
function buildEstateRooms(colliders, furnitureColliders, interactables, addBox, geo) {
  const { gymWallX, livingWallZ, bedKitchenWallX, W, D, H } = geo;
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6e523a, roughness: 0.6 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xeceae4, roughness: 0.4 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.9, roughness: 0.3 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4a642, metalness: 1, roughness: 0.25 });

  const box = (w, h, d, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.castShadow = true; m.receiveShadow = true;
    houseGroup.add(m); return m;
  };
  const addFurn = (mesh, pad, name) => furnitureColliders.push(addBox(mesh, pad, name));

  // ================= סלון (Z מ-livingWallZ עד D/2, X מ-gymWallX עד W/2) =================
  const sofaX = (gymWallX + W / 2) / 2; // 4.75 — גם מרכז ה-TV, לרוחב באמצע הקיר המלא בין הפתחים
  const tvZ = livingWallZ + WALL_T + 0.08;
  const tv = box(2.5, 1.4, 0.07, darkMat); tv.position.set(sofaX, 2.0, tvZ);
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x101418, roughness: 0.05, metalness: 0.6 }));
  tvScreen.position.set(sofaX, 2.0, tvZ + 0.045);
  houseGroup.add(tvScreen);
  const tvStand = box(2.7, 0.42, 0.48, woodMat); tvStand.position.set(sofaX, 0.21, tvZ + 0.28);
  addFurn(tvStand, 0.06, 'estate-tv-stand');

  const sofaCol = 0xc9b689, sofaMat = new THREE.MeshStandardMaterial({ color: sofaCol, roughness: 0.9 });
  const sofaZ = 3.7;
  const seat = box(2.6, 0.45, 0.9, sofaMat); seat.position.set(sofaX, 0.225, sofaZ);
  const back = box(2.6, 0.6, 0.22, sofaMat); back.position.set(sofaX, 0.7, sofaZ + 0.34);
  for (const s of [-1, 1]) { const arm = box(0.24, 0.6, 0.9, sofaMat); arm.position.set(sofaX + s * 1.3, 0.32, sofaZ); }
  addFurn(seat, 0.06, 'estate-sofa');

  const chairX = sofaX + 3.4;
  const chSeat = box(0.7, 0.45, 0.7, sofaMat); chSeat.position.set(chairX, 0.225, sofaZ - 0.3);
  const chBack = box(0.7, 0.5, 0.16, sofaMat); chBack.position.set(chairX, 0.5, sofaZ - 0.3 + 0.35);
  addFurn(chSeat, 0.06, 'estate-armchair');

  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32),
    new THREE.MeshStandardMaterial({ color: 0xbfae8e, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(sofaX, 0.011, 2.0);
  rug.receiveShadow = true; houseGroup.add(rug);

  // --- פינת עבודה: שולחן + לפטופ ---
  // באחוזה לא היה לפטופ בכלל, ולכן לא הייתה גישה ללוח התחרויות ולתפריט הנדל"ן
  // מהבית האחרון במשחק. השולחן יושב בצד המערבי של הסלון, ליד קיר אגף הכושר.
  const eDeskX = gymWallX + 1.2, eDeskZ = 2.2;
  const eDesk = box(0.7, 0.06, 1.4, woodMat); eDesk.position.set(eDeskX, 0.75, eDeskZ);
  for (const [dx, dz] of [[-0.28, -0.62], [-0.28, 0.62], [0.28, -0.62], [0.28, 0.62]]) {
    const leg = box(0.05, 0.73, 0.05, darkMat); leg.position.set(eDeskX + dx, 0.365, eDeskZ + dz);
  }
  const eLapBase = box(0.32, 0.02, 0.24, darkMat); eLapBase.position.set(eDeskX, 0.79, eDeskZ);
  const eLapScreen = box(0.32, 0.22, 0.015, darkMat);
  eLapScreen.position.set(eDeskX + 0.14, 0.89, eDeskZ); eLapScreen.rotation.z = -0.35;
  const eGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.17),
    new THREE.MeshStandardMaterial({ color: 0x88bbff, emissive: 0x5588ff, emissiveIntensity: 1.5 }));
  eGlow.position.set(eDeskX + 0.125, 0.89, eDeskZ); eGlow.rotation.y = -Math.PI / 2;
  houseGroup.add(eGlow);
  const eChair = box(0.44, 0.47, 0.44, darkMat); eChair.position.set(eDeskX + 0.95, 0.235, eDeskZ);
  addFurn(eDesk, 0.06, 'estate-desk'); addFurn(eChair, 0.06, 'estate-desk-chair');
  interactables.push({
    id: 'laptop', type: 'laptop',
    pos: new THREE.Vector3(eDeskX + 1.05, 0, eDeskZ), radius: 1.0,
    label: () => 'מחשב — תחרויות ונדל"ן',
  });

  // עמודי שיש קרוב לכניסה (משני צידי ציר הכניסה)
  const colY = H;
  [[gymWallX + 1.4, D / 2 - 1.7], [W / 2 - 1.6, D / 2 - 1.7]].forEach(([cx, cz], i) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, colY, 20),
      new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.25 }));
    col.position.set(cx, colY / 2, cz); col.castShadow = true; houseGroup.add(col);
    const capT = box(0.62, 0.1, 0.62, new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.25 })); capT.position.set(cx, colY - 0.05, cz);
    const capB = box(0.62, 0.1, 0.62, new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.25 })); capB.position.set(cx, 0.05, cz);
    const c = { minX: cx - 0.3, maxX: cx + 0.3, minZ: cz - 0.3, maxZ: cz + 0.3, name: 'estate-column-' + (i + 1) };
    colliders.push(c); furnitureColliders.push(c);
  });

  // צמחים בפינות (ללא קולידר — כמו בבתים הקודמים, דקורטיבי בלבד)
  const potMat = new THREE.MeshStandardMaterial({ color: 0xb0855e, roughness: 0.8 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7043, roughness: 0.9 });
  for (const [px, pz] of [[W / 2 - 0.6, 1.0], [W / 2 - 0.6, 6.2]]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.32, 14), potMat);
    pot.position.set(px, 0.16, pz); pot.castShadow = true; houseGroup.add(pot);
    for (let i = 0; i < 6; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.8, 6), leafMat);
      const a = (i / 6) * Math.PI * 2;
      leaf.position.set(px + Math.cos(a) * 0.09, 0.65, pz + Math.sin(a) * 0.09);
      leaf.rotation.set(Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35);
      leaf.castShadow = true; houseGroup.add(leaf);
    }
  }
  // תמונות בזהב על הקיר המזרחי
  const artCols = [0xc96f4a, 0x4a7dc9];
  artCols.forEach((c, i) => {
    const frame = box(0.7, 0.9, 0.04, goldMat);
    frame.position.set(W / 2 - WALL_T - 0.04, 1.9, 2.6 + i * 3.4); frame.rotation.y = -Math.PI / 2;
    const art = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.76), new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    art.position.set(W / 2 - WALL_T - 0.065, 1.9, 2.6 + i * 3.4); art.rotation.y = -Math.PI / 2;
    houseGroup.add(art);
  });

  // ================= חדר שינה (X מ-gymWallX עד bedKitchenWallX, Z מ--D/2 עד livingWallZ) =================
  const bedX = gymWallX + 3.6, bedZ = -D / 2 + 1.5;
  const bframe = box(1.9, 0.34, 2.3, woodMat); bframe.position.set(bedX, 0.17, bedZ);
  const bmattress = box(1.8, 0.22, 2.15, whiteMat); bmattress.position.set(bedX, 0.42, bedZ);
  const bhead = box(1.9, 0.85, 0.09, woodMat); bhead.position.set(bedX, 0.58, bedZ - 1.18);
  const bpillow1 = box(0.7, 0.13, 0.42, whiteMat); bpillow1.position.set(bedX - 0.42, 0.58, bedZ - 0.78);
  const bpillow2 = box(0.7, 0.13, 0.42, whiteMat); bpillow2.position.set(bedX + 0.42, 0.58, bedZ - 0.78);
  const blanket = box(1.82, 0.08, 1.25, new THREE.MeshStandardMaterial({ color: 0x8a7040, roughness: 0.9 }));
  blanket.position.set(bedX, 0.55, bedZ + 0.45);
  addFurn(bframe, 0.06, 'estate-bed');

  const wardX = bedKitchenWallX - WALL_T / 2 - 0.02 - 0.375, wardZ = bedZ + 3.3;
  const ward = box(0.75, 2.2, 1.3, whiteMat); ward.position.set(wardX, 1.1, wardZ);
  const wh1 = box(0.03, 0.28, 0.03, steelMat); wh1.position.set(wardX + 0.4, 1.1, wardZ - 0.18);
  const wh2 = box(0.03, 0.28, 0.03, steelMat); wh2.position.set(wardX + 0.4, 1.1, wardZ + 0.18);
  addFurn(ward, 0.06, 'estate-wardrobe');
  interactables.push({
    id: 'wardrobe', type: 'wardrobe',
    pos: new THREE.Vector3(wardX - 0.9, 0, wardZ), radius: 1.0,
    label: () => 'ארון בגדים',
  });

  // ================= מטבח (X מ-bedKitchenWallX עד W/2, Z מ--D/2 עד livingWallZ) =================
  const counterX = bedKitchenWallX + 2.15, counterZ = -D / 2 + 0.7;
  const counterMat = new THREE.MeshStandardMaterial({ color: 0xdcd6c8, roughness: 0.15 });
  const counter = box(2.6, 0.92, 0.62, counterMat); counter.position.set(counterX, 0.46, counterZ);
  const counterTop = box(2.64, 0.04, 0.66, darkMat); counterTop.position.set(counterX, 0.94, counterZ);
  addFurn(counter, 0.06, 'estate-counter');

  const fridgeX = counterX + 3.0;
  const fridge = box(1.3, 1.9, 0.68, steelMat); fridge.position.set(fridgeX, 0.95, counterZ);
  const seam = box(0.02, 1.7, 0.05, darkMat); seam.position.set(fridgeX, 0.95, counterZ + 0.36);
  addFurn(fridge, 0.06, 'estate-fridge');

  const islandX = bedKitchenWallX + (W / 2 - bedKitchenWallX) / 2, islandZ = -D / 2 + 3.7;
  const island = box(1.6, 0.9, 2.1, counterMat); island.position.set(islandX, 0.45, islandZ);
  const islandTop = box(1.66, 0.05, 2.16, darkMat); islandTop.position.set(islandX, 0.925, islandZ);
  addFurn(island, 0.06, 'estate-island');

  interactables.push({
    id: 'kitchen', type: 'kitchen',
    pos: new THREE.Vector3(counterX, 0, counterZ + 0.85), radius: 1.1,
    label: () => 'מטבח — אוכל ואנרגיה',
  });
}
