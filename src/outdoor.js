// ===== העולם החיצוני: קרקע, יער, שביל ריצה+צ'קפוינטים, יום-לילה, חיות =====
import * as THREE from 'three';
import { pbrMaterial } from './assets.js';
import { state, save } from './state.js';
import { moneyPopup, toast } from './ui.js';
import { applyMuscles } from './player.js';
import { checkMissions, notifyTrailLap } from './missions.js';
import { disposeSubtree } from './dispose.js';

const WORLD_HALF = 55;
const PATH_WIDTH = 1.6;
const N_CHECKPOINTS = 9;
const DAY_SECONDS = 600; // מחזור יום-לילה מלא (10 דקות)

let outdoorGroup = null;

export function buildOutdoor(scene, houseRect, tier, avoidRect, groundHoleRect) {
  if (outdoorGroup) {
    scene.remove(outdoorGroup);
    disposeSubtree(outdoorGroup);
  }
  outdoorGroup = new THREE.Group();
  scene.add(outdoorGroup);

  const colliders = [];
  const bounds = { minX: -WORLD_HALF, maxX: WORLD_HALF, minZ: -WORLD_HALF, maxZ: WORLD_HALF };

  // avoidRect (אופציונלי): מלבן נוסף לחסימה — משמש לפריסת הבריכה (pool.js) כדי שיער/
  // סלעים/פרחים/חיות לא יצמחו בתוך שטח הבריכה והדק שלה
  const nearHouse = (x, z, margin) =>
    (x > houseRect.minX - margin && x < houseRect.maxX + margin &&
     z > houseRect.minZ - margin && z < houseRect.maxZ + margin) ||
    (avoidRect &&
     x > avoidRect.minX - margin && x < avoidRect.maxX + margin &&
     z > avoidRect.minZ - margin && z < avoidRect.maxZ + margin);

  // ---------- מסלול הריצה (נבנה ראשון — היער והפרחים נמנעים ממנו) ----------
  const pathPoints = buildPathPoints();
  const distToPath = (x, z) => {
    let best = Infinity;
    for (let i = 0; i < pathPoints.length; i += 2) { // דגימה כל נקודה שנייה — מספיק לבדיקת מרחק בזמן בנייה
      const d = Math.hypot(x - pathPoints[i].x, z - pathPoints[i].z);
      if (d < best) best = d;
    }
    return best;
  };

  // ---------- קרקע ----------
  // המישור הענק הזה חוצה גם את מקום הבריכה; בלי "לחתוך" בו חור באזור הבריכה הוא
  // חוסם/מתנגש עם רצפת הבריכה השקועה (הקרקע גבוהה יותר מרצפת הבריכה מכל זווית צפייה
  // מלמעלה). groundHoleRect (אם קיים) הוא בדיוק שטח המים — הדק שמעליו ממילא מכסה
  // ויזואלית את הרווח שבין קצה החור לקצה הדק.
  const groundMat = pbrMaterial('aerial_grass_rock', { repeat: [46, 46] });
  let groundGeo;
  if (groundHoleRect) {
    // ShapeGeometry + rotation.x=-90°: מיפוי מקומי→עולם הוא (x,y)→(x,-y) — לכן
    // ממירים כל נקודת עולם (wx,wz) ל-(wx,-wz) לפני בניית הצורה/החור
    const toLocal = (wx, wz) => [wx, -wz];
    const shape = new THREE.Shape();
    const [ox0, oy0] = toLocal(-WORLD_HALF, -WORLD_HALF);
    const [ox1, oy1] = toLocal(WORLD_HALF, -WORLD_HALF);
    const [ox2, oy2] = toLocal(WORLD_HALF, WORLD_HALF);
    const [ox3, oy3] = toLocal(-WORLD_HALF, WORLD_HALF);
    shape.moveTo(ox0, oy0); shape.lineTo(ox1, oy1); shape.lineTo(ox2, oy2); shape.lineTo(ox3, oy3); shape.closePath();
    const hole = new THREE.Path();
    const { minX, maxX, minZ, maxZ } = groundHoleRect;
    const [hx0, hy0] = toLocal(minX, minZ);
    const [hx1, hy1] = toLocal(maxX, minZ);
    const [hx2, hy2] = toLocal(maxX, maxZ);
    const [hx3, hy3] = toLocal(minX, maxZ);
    hole.moveTo(hx0, hy0); hole.lineTo(hx1, hy1); hole.lineTo(hx2, hy2); hole.lineTo(hx3, hy3); hole.closePath();
    shape.holes.push(hole);
    groundGeo = new THREE.ShapeGeometry(shape, 1);
    // UV גס (יחסי לגודל העולם) — כדי ש-repeat על הטקסטורה ימשיך להיראות סביר
    const uv = groundGeo.attributes.uv;
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + WORLD_HALF) / (WORLD_HALF * 2), (pos.getY(i) + WORLD_HALF) / (WORLD_HALF * 2));
    }
    uv.needsUpdate = true;
  } else {
    groundGeo = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2);
  }
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  outdoorGroup.add(ground);

  // ---------- יער + סלעים + פרחים + שיחים + ערימת עצים ----------
  buildForest(colliders, nearHouse, distToPath);
  buildRocks(nearHouse, distToPath);
  buildFlowers(nearHouse, distToPath);
  buildBushes(nearHouse, distToPath);
  buildWoodpile(houseRect);

  // ---------- שביל + צ'קפוינטים ----------
  const pathMat = pbrMaterial('forest_floor', { repeat: [1, 6] });
  const pathGeo = buildPathRibbon(pathPoints, PATH_WIDTH);
  const pathMesh = new THREE.Mesh(pathGeo, pathMat);
  pathMesh.receiveShadow = true;
  outdoorGroup.add(pathMesh);

  const checkpoints = [];
  for (let k = 0; k < N_CHECKPOINTS; k++) {
    const idx = Math.floor((k / N_CHECKPOINTS) * pathPoints.length);
    const p = pathPoints[idx];
    const next = pathPoints[(idx + 3) % pathPoints.length];
    const tangent = new THREE.Vector3().subVectors(next, p).setY(0).normalize();
    const gate = buildCheckpointGate(p, tangent);
    outdoorGroup.add(gate.group);
    checkpoints.push({ pos: p, gate, pulseT: 0 });
  }
  let nextCheckIdx = 0;

  // ---------- יום-לילה: שמש, המיספרה, שמיים, כוכבים, שמש/ירח חזותיים ----------
  const hemi = new THREE.HemisphereLight(0xbdd3ee, 0x54473a, 0.6);
  outdoorGroup.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff3e0, 1.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -15; sun.shadow.camera.right = 15;
  sun.shadow.camera.top = 15; sun.shadow.camera.bottom = -15;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 55;
  sun.shadow.bias = -0.0006;
  outdoorGroup.add(sun);
  // יעד השמש חייב להיות בגרף הסצנה כדי שהמטריצה שלו תתעדכן. בעבר הוא נוסף
  // ישירות ל-scene ולכן נשאר יתום בכל בנייה מחדש (אובייקט מצטבר לכל קניית בית).
  // outdoorGroup יושב בראשית הצירים בלי טרנספורם — התוצאה זהה, וההסרה נקייה.
  outdoorGroup.add(sun.target);

  const starsGeo = new THREE.BufferGeometry();
  const STAR_N = 700;
  const starPos = new Float32Array(STAR_N * 3);
  for (let i = 0; i < STAR_N; i++) {
    // פיזור על כיפת שמיים (חצי-כדור עליון), רדיוס גדול
    const a = Math.random() * Math.PI * 2;
    const h = Math.random() * 0.85 + 0.1; // גובה יחסי מעל האופק
    const r = 95;
    const y = h * r;
    const flat = Math.sqrt(Math.max(0, r * r - y * y));
    starPos[i * 3] = Math.cos(a) * flat;
    starPos[i * 3 + 1] = y;
    starPos[i * 3 + 2] = Math.sin(a) * flat;
  }
  starsGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starsMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, sizeAttenuation: false, transparent: true, opacity: 0 });
  const stars = new THREE.Points(starsGeo, starsMat);
  outdoorGroup.add(stars);

  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff2c8 }));
  const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 12), new THREE.MeshBasicMaterial({ color: 0xd8e2f0 }));
  outdoorGroup.add(sunDisc, moonDisc);

  // ---------- חיות ----------
  const birds = buildBirds();
  const butterflies = buildButterflies(nearHouse);
  const rabbits = buildRabbits(nearHouse);
  birds.forEach(b => outdoorGroup.add(b.group));
  butterflies.forEach(b => outdoorGroup.add(b.group));
  rabbits.forEach(r => outdoorGroup.add(r.group));

  // ---------- מצב יום-לילה ----------
  const sky = {
    stops: [
      [0.00, 0x2a3550], [0.07, 0xf3b988], [0.25, 0x8ec6f0], [0.45, 0xf0a868],
      [0.52, 0xd8623f], [0.62, 0x212c48], [0.75, 0x05070c], [0.90, 0x1c2740], [1.00, 0x2a3550],
    ].map(([t, c]) => [t, new THREE.Color(c)]),
  };
  function sampleSky(t) {
    const s = sky.stops;
    for (let i = 0; i < s.length - 1; i++) {
      if (t >= s[i][0] && t <= s[i + 1][0]) {
        const f = (t - s[i][0]) / (s[i + 1][0] - s[i][0] || 1);
        return s[i][1].clone().lerp(s[i + 1][1], f);
      }
    }
    return s[0][1].clone();
  }

  const outdoorApi = {
    colliders, bounds,
    timeScale: 1,
    timeOfDay: 0.22, // מתחילים בבוקר
    houseRect,
    checkpoints, pathPoints,
    windowMat: null, entranceLight: null, entranceBulbMat: null, // מחוברים ע"י world.js אחרי שהבית נבנה

    update(dt, playerPos) {
      const t = (this.timeOfDay = (this.timeOfDay + (dt * this.timeScale) / DAY_SECONDS) % 1);
      const phi = (t - 0.25) * Math.PI * 2;
      const elevation = Math.cos(phi);       // -1..1, 1=צהריים, 0=זריחה/שקיעה, -1=חצות
      const eastWest = Math.sin(phi);
      const dir = new THREE.Vector3(eastWest, elevation, 0.32).normalize();

      if (playerPos) {
        sun.position.copy(playerPos).addScaledVector(dir, 25);
        sun.target.position.copy(playerPos);
        sunDisc.position.copy(playerPos).addScaledVector(dir, 85);
        moonDisc.position.copy(playerPos).addScaledVector(dir, -85);
      }

      const dayAmt = THREE.MathUtils.clamp(elevation * 2.4, 0, 1);
      const goldenAmt = 1 - THREE.MathUtils.clamp(Math.abs(elevation) * 3.2, 0, 1);
      sun.intensity = Math.max(0, elevation) * 1.9;
      sun.color.setHex(0xfff3e0).lerp(new THREE.Color(0xffa85a), goldenAmt * 0.85);
      hemi.intensity = 0.16 + dayAmt * 0.62;
      hemi.color.setHex(0x0e1730).lerp(new THREE.Color(0xbdd3ee), dayAmt);
      hemi.groundColor.setHex(0x0a0a10).lerp(new THREE.Color(0x54473a), dayAmt);

      scene.background = scene.background || new THREE.Color();
      scene.background.copy(sampleSky(t));
      // עוצמת סביבת ה-HDRI קבועה במקור (הוגדרה פעם אחת ל-0.35) — לא תלויה ביום/לילה,
      // מה שהיה משאיר את הלילה בחוץ בהיר מדי. מווסתים אותה כאן יחד עם שאר התאורה.
      scene.environmentIntensity = 0.04 + dayAmt * 0.32;

      starsMat.opacity = THREE.MathUtils.clamp(-elevation * 1.6, 0, 0.9);
      sunDisc.visible = elevation > -0.08;
      moonDisc.visible = elevation < 0.15;
      sunDisc.material.opacity = 1;
      const moonAmt = THREE.MathUtils.clamp(-elevation * 2, 0.15, 1);
      moonDisc.material.color.setRGB(0.85 * moonAmt + 0.1, 0.9 * moonAmt + 0.1, moonAmt + 0.1);

      const isNightK = THREE.MathUtils.clamp(-elevation * 2.5 + 0.3, 0, 1);
      this.isNightK = isNightK; // נחשף החוצה — pool.js משתמש בזה לתאורה תת-מימית (tier 3)
      if (this.windowMat) {
        this.windowMat.emissiveIntensity += (isNightK * 0.9 - this.windowMat.emissiveIntensity) * Math.min(1, dt * 2);
        this.windowMat.emissive.setHex(0xffcf8e);
      }
      if (this.entranceLight) {
        this.entranceLight.intensity += (isNightK * 3.2 - this.entranceLight.intensity) * Math.min(1, dt * 2);
      }
      if (this.entranceBulbMat) {
        this.entranceBulbMat.emissiveIntensity = isNightK * 2.4;
        this.entranceBulbMat.emissive.setHex(0xffcf8e);
      }

      // --- חיות ---
      const gt = performance.now() / 1000;
      updateBirds(birds, gt, dt);
      updateButterflies(butterflies, gt, dt, playerPos);
      updateRabbits(rabbits, dt, playerPos);

      // --- צ'קפוינטים ---
      if (playerPos) {
        for (const cp of checkpoints) {
          if (cp.pulseT > 0) {
            cp.pulseT = Math.max(0, cp.pulseT - dt * 2.2);
            const s = 1 + Math.sin(cp.pulseT * Math.PI) * 0.5;
            cp.gate.ring.scale.setScalar(s);
            cp.gate.ringMat.emissiveIntensity = 1.8 + cp.pulseT * 3;
          }
        }
        const target = checkpoints[nextCheckIdx];
        const d = Math.hypot(playerPos.x - target.pos.x, playerPos.z - target.pos.z);
        if (d < 1.2) {
          state.muscles.legs += 2;
          state.money += 3;
          moneyPopup('+3₪ · +2 XP', 'xp');
          applyMuscles();
          target.pulseT = 1;
          const wasLast = nextCheckIdx === checkpoints.length - 1;
          nextCheckIdx = (nextCheckIdx + 1) % checkpoints.length;
          if (wasLast) {
            state.money += 25;
            toast('🏃 הקפה מלאה! בונוס +25₪', 'gold');
            notifyTrailLap(); // משימת m21 — קוראת checkMissions()+save() בעצמה, בנוסף לקריאות שכבר קורות כאן
          }
          save();
          checkMissions();
        }
      }
    },
  };
  return outdoorApi;
}

// =========================================================================
// ---------- מסלול ----------
function buildPathPoints() {
  const N = 140;
  const pts = [];
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    const wobble = 1 + 0.09 * Math.sin(th * 3 + 0.7) + 0.05 * Math.sin(th * 5 + 2.1);
    pts.push(new THREE.Vector3(Math.cos(th) * 30 * wobble, 0.015, Math.sin(th) * 24 * wobble));
  }
  return pts;
}

function buildPathRibbon(points, width) {
  const n = points.length;
  const positions = [], uvs = [], indices = [];
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    const tangent = new THREE.Vector3().subVectors(next, prev).setY(0).normalize();
    const perp = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const inner = new THREE.Vector3().copy(p).addScaledVector(perp, -width / 2);
    const outer = new THREE.Vector3().copy(p).addScaledVector(perp, width / 2);
    positions.push(inner.x, inner.y, inner.z, outer.x, outer.y, outer.z);
    const v = (i / n) * 22;
    uvs.push(0, v, 1, v);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = i * 2 + 1, c = ((i + 1) % n) * 2, d = ((i + 1) % n) * 2 + 1;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildCheckpointGate(pos, tangent) {
  const yaw = Math.atan2(tangent.x, tangent.z);
  const perp = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, emissive: 0x59d98c, emissiveIntensity: 1.0 });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xffe89a, emissive: 0xffd76a, emissiveIntensity: 1.8, transparent: true, opacity: 0.92 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.055, 12, 28), ringMat);
  ring.position.set(pos.x, 1.1, pos.z);
  ring.rotation.y = yaw;
  for (const s of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.1, 8), poleMat);
    pole.position.set(pos.x + perp.x * 0.82 * s, 1.05, pos.z + perp.z * 0.82 * s);
    group.add(pole);
  }
  group.add(ring);
  return { group, ring, ringMat };
}

// ---------- יער ----------
function buildForest(colliders, nearHouse, distToPath) {
  const candidates = [];
  const RING_COUNT = 78;
  for (let i = 0; i < RING_COUNT; i++) {
    const ang = (i / RING_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
    const r = 46 + Math.random() * 6;
    candidates.push({ x: Math.cos(ang) * r, z: Math.sin(ang) * r, border: true });
  }
  let tries = 0;
  const scattered = [];
  while (scattered.length < 140 && tries < 6000) {
    tries++;
    const x = (Math.random() * 2 - 1) * 50, z = (Math.random() * 2 - 1) * 50;
    const r = Math.hypot(x, z);
    if (r > 44 || r < 8) continue;
    if (nearHouse(x, z, 5)) continue;
    if (distToPath(x, z) < 2.6) continue;
    scattered.push({ x, z, border: false });
  }
  candidates.push(...scattered);

  const count = candidates.length;
  const trunkGeo = new THREE.CylinderGeometry(0.13, 0.19, 1.6, 7);
  const f1Geo = new THREE.ConeGeometry(1.05, 1.7, 7);
  const f2Geo = new THREE.ConeGeometry(0.8, 1.4, 7);
  const f3Geo = new THREE.ConeGeometry(0.52, 1.05, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b4530, roughness: 0.9 });
  const foliageMat1 = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const foliageMat2 = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const foliageMat3 = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });

  const trunk = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const f1 = new THREE.InstancedMesh(f1Geo, foliageMat1, count);
  const f2 = new THREE.InstancedMesh(f2Geo, foliageMat2, count);
  const f3 = new THREE.InstancedMesh(f3Geo, foliageMat3, count);
  trunk.castShadow = true; trunk.receiveShadow = true;
  f1.castShadow = f2.castShadow = f3.castShadow = true;

  const dummy = new THREE.Object3D();
  const greens = [0x3d6b34, 0x4a7a3a, 0x577a2e, 0x3a5c2a, 0x5c7a42];

  candidates.forEach((c, i) => {
    const scale = 0.8 + Math.random() * 0.6;
    const rot = Math.random() * Math.PI * 2;
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(scale, scale, scale);

    dummy.position.set(c.x, (1.6 * scale) / 2, c.z);
    dummy.updateMatrix();
    trunk.setMatrixAt(i, dummy.matrix);

    const col = new THREE.Color(greens[(Math.random() * greens.length) | 0]);
    [[f1, 1.3], [f2, 1.9], [f3, 2.35]].forEach(([layer, hOff]) => {
      dummy.position.set(c.x, hOff * scale, c.z);
      dummy.updateMatrix();
      layer.setMatrixAt(i, dummy.matrix);
      layer.setColorAt(i, col);
    });

    if (c.border) {
      const half = 0.95 * scale;
      colliders.push({ minX: c.x - half, maxX: c.x + half, minZ: c.z - half, maxZ: c.z + half, name: 'tree-border-' + i });
    }
  });

  trunk.instanceMatrix.needsUpdate = true;
  [f1, f2, f3].forEach(l => { l.instanceMatrix.needsUpdate = true; if (l.instanceColor) l.instanceColor.needsUpdate = true; });
  outdoorGroup.add(trunk, f1, f2, f3);
}

function buildRocks(nearHouse, distToPath) {
  const N = 20;
  const geo = new THREE.IcosahedronGeometry(0.4, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0x8b877e, roughness: 0.95 });
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.castShadow = true; mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  let made = 0, tries = 0;
  while (made < N && tries < 3000) {
    tries++;
    const x = (Math.random() * 2 - 1) * 48, z = (Math.random() * 2 - 1) * 48;
    if (nearHouse(x, z, 4) || distToPath(x, z) < 1.6) continue;
    dummy.position.set(x, 0.15, z);
    dummy.rotation.set(Math.random(), Math.random() * Math.PI * 2, Math.random());
    dummy.scale.set(0.6 + Math.random() * 1.1, 0.4 + Math.random() * 0.7, 0.6 + Math.random() * 1.1);
    dummy.updateMatrix();
    mesh.setMatrixAt(made, dummy.matrix);
    made++;
  }
  mesh.instanceMatrix.needsUpdate = true;
  outdoorGroup.add(mesh);
}

function buildFlowers(nearHouse, distToPath) {
  const CLUSTERS = 6, PER = 18;
  const geo = new THREE.SphereGeometry(0.09, 6, 5);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
  const total = CLUSTERS * PER;
  const mesh = new THREE.InstancedMesh(geo, mat, total);
  const stemGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.32, 5);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3d6b34, roughness: 0.9 });
  const stems = new THREE.InstancedMesh(stemGeo, stemMat, total);
  const dummy = new THREE.Object3D();
  const colors = [0xe85d8a, 0xf5c542, 0xb769e0, 0xffffff, 0xf08a3c];
  let idx = 0;
  for (let c = 0; c < CLUSTERS; c++) {
    let cx, cz, tries = 0;
    do { cx = (Math.random() * 2 - 1) * 42; cz = (Math.random() * 2 - 1) * 42; tries++; }
    while (tries < 200 && (nearHouse(cx, cz, 4) || distToPath(cx, cz) < 2.2));
    for (let p = 0; p < PER; p++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 2.4;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      dummy.position.set(x, 0.16, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(0.8 + Math.random() * 0.6);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      mesh.setColorAt(idx, new THREE.Color(colors[(Math.random() * colors.length) | 0]));
      dummy.position.set(x, 0.16, z); dummy.updateMatrix();
      stems.setMatrixAt(idx, dummy.matrix);
      idx++;
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  stems.instanceMatrix.needsUpdate = true;
  outdoorGroup.add(stems, mesh);
}

function buildBushes(nearHouse, distToPath) {
  const N = 26;
  const geo = new THREE.SphereGeometry(0.42, 8, 6);
  const mat = new THREE.MeshStandardMaterial({ color: 0x3f6b36, roughness: 0.95 });
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.castShadow = true; mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  let made = 0, tries = 0;
  while (made < N && tries < 3000) {
    tries++;
    const x = (Math.random() * 2 - 1) * 46, z = (Math.random() * 2 - 1) * 46;
    if (nearHouse(x, z, 4) || distToPath(x, z) < 2.0) continue;
    dummy.position.set(x, 0.28, z);
    dummy.scale.set(0.9 + Math.random() * 0.6, 0.55 + Math.random() * 0.35, 0.9 + Math.random() * 0.6);
    dummy.rotation.y = Math.random() * Math.PI * 2;
    dummy.updateMatrix();
    mesh.setMatrixAt(made, dummy.matrix);
    made++;
  }
  mesh.instanceMatrix.needsUpdate = true;
  outdoorGroup.add(mesh);
}

function buildWoodpile(houseRect) {
  const g = new THREE.Group();
  const logMat = new THREE.MeshStandardMaterial({ color: 0x6b4a30, roughness: 0.9 });
  const rings = 2, perRow = 4;
  for (let row = 0; row < rings; row++) {
    for (let i = 0; i < perRow; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.1, 10), logMat);
      log.rotation.z = Math.PI / 2;
      log.position.set(i * 0.24 - 0.36, 0.13 + row * 0.24, 0);
      log.castShadow = true; log.receiveShadow = true;
      g.add(log);
    }
  }
  g.position.set(houseRect.minX - 2.2, 0, houseRect.maxZ + 1.5);
  outdoorGroup.add(g);
}

// ---------- חיות: ציפורים ----------
function buildBirds() {
  const flocks = [];
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3a3f47, roughness: 0.8 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.8, side: THREE.DoubleSide });
  for (let f = 0; f < 3; f++) {
    const center = { x: (Math.random() * 2 - 1) * 30, z: (Math.random() * 2 - 1) * 30 };
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 6), bodyMat);
      body.rotation.z = Math.PI / 2;
      const wingL = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.09), wingMat);
      wingL.position.x = -0.06;
      const wingR = wingL.clone(); wingR.position.x = 0.06;
      group.add(body, wingL, wingR);
      flocks.push({
        group, wingL, wingR,
        center, radius: 6 + Math.random() * 6, height: 9 + Math.random() * 6,
        speed: 0.25 + Math.random() * 0.15, phase: Math.random() * Math.PI * 2,
        flapRate: 7 + Math.random() * 3, flapPhase: Math.random() * Math.PI * 2,
      });
    }
  }
  return flocks;
}
function updateBirds(birds, gt, dt) {
  for (const b of birds) {
    const ang = gt * b.speed + b.phase;
    const x = b.center.x + Math.cos(ang) * b.radius;
    const z = b.center.z + Math.sin(ang * 2) * b.radius * 0.6;
    const y = b.height + Math.sin(ang * 1.7) * 1.2;
    b.group.position.set(x, y, z);
    const fwdX = -Math.sin(ang) * b.radius, fwdZ = Math.cos(ang * 2) * 2 * b.radius * 0.6;
    b.group.rotation.y = Math.atan2(fwdX, fwdZ || 0.001);
    const flap = Math.sin(gt * b.flapRate + b.flapPhase) * 0.9;
    b.wingL.rotation.z = flap; b.wingR.rotation.z = -flap;
  }
}

// ---------- חיות: פרפרים ----------
function buildButterflies(nearHouse) {
  const arr = [];
  const colors = [0xe8536f, 0xf5c542, 0x6bb2ff, 0xffffff, 0xb769e0];
  for (let i = 0; i < 8; i++) {
    let x, z, tries = 0;
    do { x = (Math.random() * 2 - 1) * 40; z = (Math.random() * 2 - 1) * 40; tries++; }
    while (tries < 100 && nearHouse(x, z, 6));
    const mat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.6, side: THREE.DoubleSide, emissive: colors[i % colors.length], emissiveIntensity: 0.15 });
    const group = new THREE.Group();
    const wL = new THREE.Mesh(new THREE.CircleGeometry(0.09, 3), mat);
    wL.position.x = -0.04;
    const wR = wL.clone(); wR.position.x = 0.04; wR.scale.x = -1;
    group.add(wL, wR);
    const pos = new THREE.Vector3(x, 0.7 + Math.random() * 0.6, z);
    group.position.copy(pos);
    arr.push({ group, wL, wR, pos, target: pos.clone(), speed: 0.5 + Math.random() * 0.4, flapPhase: Math.random() * 10, retimer: 0 });
  }
  return arr;
}
function updateButterflies(arr, gt, dt, playerPos) {
  for (const b of arr) {
    b.retimer -= dt;
    if (b.retimer <= 0 || b.pos.distanceTo(b.target) < 0.15) {
      b.target.set(b.pos.x + (Math.random() * 2 - 1) * 2.2, 0.6 + Math.random() * 0.8, b.pos.z + (Math.random() * 2 - 1) * 2.2);
      b.retimer = 1.5 + Math.random() * 2;
    }
    b.pos.lerp(b.target, Math.min(1, dt * b.speed));
    b.group.position.copy(b.pos);
    const flap = Math.sin(gt * 14 + b.flapPhase);
    b.wL.rotation.y = flap * 1.1; b.wR.rotation.y = -flap * 1.1;
    const dx = b.target.x - b.pos.x, dz = b.target.z - b.pos.z;
    if (Math.hypot(dx, dz) > 0.05) b.group.rotation.y = Math.atan2(dx, dz);
  }
}

// ---------- חיות: ארנבות ----------
function buildRabbits(nearHouse) {
  const arr = [];
  const furMat = new THREE.MeshStandardMaterial({ color: 0xcbb89a, roughness: 0.95 });
  for (let i = 0; i < 4; i++) {
    let x, z, tries = 0;
    do { x = (Math.random() * 2 - 1) * 42; z = (Math.random() * 2 - 1) * 42; tries++; }
    while (tries < 100 && nearHouse(x, z, 8));
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), furMat);
    body.scale.set(1, 0.85, 1.3);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), furMat);
    head.position.set(0, 0.08, 0.18);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.18, 6), furMat);
      ear.position.set(s * 0.045, 0.2, 0.16); ear.rotation.x = -0.2;
      group.add(ear);
    }
    body.position.y = 0.16;
    group.add(body, head);
    const home = new THREE.Vector3(x, 0, z);
    group.position.copy(home);
    arr.push({ group, pos: home.clone(), home: home.clone(), mode: 'idle', hopT: Math.random() * 2, fleeT: 0, hopPhase: 0, dir: Math.random() * Math.PI * 2 });
  }
  return arr;
}
function updateRabbits(arr, dt, playerPos) {
  for (const r of arr) {
    if (playerPos) {
      const d = Math.hypot(playerPos.x - r.pos.x, playerPos.z - r.pos.z);
      if (r.mode === 'idle' && d < 3) { r.mode = 'flee'; r.fleeT = 8 + Math.random() * 4; }
      if (r.mode === 'flee') {
        r.fleeT -= dt;
        const away = Math.atan2(r.pos.x - playerPos.x, r.pos.z - playerPos.z);
        r.dir = away;
        if (r.fleeT <= 0 && d > 8) { r.mode = 'idle'; r.home.copy(r.pos); r.hopT = 1 + Math.random() * 2; }
      }
    }
    const hopSpeed = r.mode === 'flee' ? 6 : 2;
    const hopDist = r.mode === 'flee' ? 0.55 : 0.16;
    r.hopT -= dt;
    if (r.hopT <= 0) {
      if (r.mode === 'idle') r.dir += (Math.random() - 0.5) * 1.2;
      r.pos.x += Math.sin(r.dir) * hopDist;
      r.pos.z += Math.cos(r.dir) * hopDist;
      r.hopT = r.mode === 'flee' ? 0.22 : (0.6 + Math.random() * 1.4);
      r.hopPhase = 1;
    }
    if (r.hopPhase > 0) {
      r.hopPhase = Math.max(0, r.hopPhase - dt * hopSpeed);
      r.group.position.set(r.pos.x, Math.sin(r.hopPhase * Math.PI) * (r.mode === 'flee' ? 0.35 : 0.12), r.pos.z);
    } else {
      r.group.position.set(r.pos.x, 0, r.pos.z);
    }
    r.group.rotation.y = r.dir;
  }
}
