// ===== הדמות: תנועה, מצלמה, גדילת שרירים, אנימציות אימון =====
import * as THREE from 'three';
import { retargetClip } from 'three/addons/utils/SkeletonUtils.js';
import { loadCharacter } from './assets.js';
import { state, muscleLevel } from './state.js';
import { OUTFITS, TREADMILL_BELT_HEIGHT } from './config.js';
import { settings } from './settings.js';
import { sfx } from './audio.js';
import { createLocomotionState, updateLocomotion, updateSwim, SWIM_HIP_SUBMERGE } from './locomotion.js';

export const player = {
  model: null, mixer: null, bones: {}, actions: {},
  pos: new THREE.Vector3(), yaw: 0,
  camYaw: 0, camPitch: 0.28,
  speed: 0, moving: false,
  exercising: null,      // {group, standYaw}
  exercisePose: 0,       // 0..1 עוצמת הכפיפה הנוכחית
  repIndex: 0,
  swimming: null,        // {swimBounds, waterY, dockPos} — פעיל כששוחים בבריכה
  materials: [],
  loco: createLocomotionState(),
};

const CAM_DIST = 3.4, CAM_HEIGHT = 1.55;

export const keys = {};
window.addEventListener('keydown', e => { keys[e.code] = true; });
window.addEventListener('keyup', e => { keys[e.code] = false; });

// מנקה מקשים "תקועים" — מקש שהיה לחוץ ברגע שהחלון איבד פוקוס לא מקבל keyup לעולם,
// והדמות הייתה ממשיכה לרוץ לבד עד הלחיצה הבאה
export function clearKeys() {
  for (const k of Object.keys(keys)) keys[k] = false;
}

export async function initPlayer(scene, avatarId) {
  const { human, soldier } = await loadCharacter(avatarId);
  const model = human.scene;
  model.traverse(o => {
    if (o.isMesh || o.isSkinnedMesh) {
      o.castShadow = true; o.receiveShadow = true;
      o.frustumCulled = false;
      if (o.material) {
        o.material = o.material.clone();
        o.material.baseColor = o.material.color.clone();
        // צובעים רק בגדים, לא עור/פנים
        if (/Outfit_Top|Outfit_Bottom|Outfit_Footwear|Headwear/.test(o.name)) {
          player.materials.push(o.material);
        }
      }
    }
    if (o.isBone) player.bones[o.name] = o;
  });
  scene.add(model);
  player.model = model;

  // --- שמירת מנח הבסיס של הדמות (משמש לתרגילים ולריטרגט) ---
  const tgtBind = {};
  const tgtBindPos = {};
  for (const [name, b] of Object.entries(player.bones)) {
    tgtBind[name] = b.quaternion.clone();
    tgtBindPos[name] = b.position.clone();
  }
  player.bindPose = tgtBind;
  player.bindPos = tgtBindPos;

  // --- ריטרגט מלא בעולם: דוגמים את אנימציית החייל פריים-פריים,
  // ולכל עצם מציבים את הסיבוב העולמי הנכון על שלד היעד.
  // W_tgt = W_src_anim · (W_src_bind⁻¹ · W_tgt_bind) — מתקן גם A-pose מול T-pose וגם פיתולי צירים
  player.mixer = new THREE.AnimationMixer(model);
  const baked = bakeRetargetedClips(soldier, model);
  for (const [name, clip] of Object.entries(baked)) {
    player.actions[name] = player.mixer.clipAction(clip);
  }
  playAction('Idle');

  // בניית מערכת השרירים והפעלת המצב השמור
  buildMuscleMorphs(model);
  applyMuscles();
  applyOutfit();
  buildProps(scene);
  return model;
}

// ---------- משקולות אמיתיות בידיים בזמן תרגיל ----------
function buildProps(scene) {
  const iron = new THREE.MeshStandardMaterial({ color: 0x33363c, roughness: 0.35, metalness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.9 });

  // מוט עם פלטות (לבנץ' ולסקוואט)
  const bar = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.75, 12), iron);
  rod.rotation.z = Math.PI / 2;
  bar.add(rod);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.17 - i * 0.05, 0.17 - i * 0.05, 0.042, 22), dark);
    p.rotation.z = Math.PI / 2;
    p.position.x = s * (0.73 + i * 0.052);
    bar.add(p);
  }
  bar.traverse(o => { if (o.isMesh) o.castShadow = true; });
  bar.visible = false;
  scene.add(bar);
  player.propBar = bar;

  // זוג משקולות יד (לכפיפות מרפק)
  const mkDumbbell = () => {
    const d = new THREE.Group();
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.27, 10), iron);
    r.rotation.z = Math.PI / 2;
    d.add(r);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.075, 16), dark);
      p.rotation.z = Math.PI / 2;
      p.position.x = s * 0.1;
      d.add(p);
    }
    d.traverse(o => { if (o.isMesh) o.castShadow = true; });
    d.visible = false;
    scene.add(d);
    return d;
  };
  player.propDbL = mkDumbbell();
  player.propDbR = mkDumbbell();
}

const _pv1 = new THREE.Vector3(), _pv2 = new THREE.Vector3(), _pv3 = new THREE.Vector3(), _pv4 = new THREE.Vector3();
const _X_AXIS = new THREE.Vector3(1, 0, 0);
function updateProps() {
  if (!player.propBar || !player.exercising) return;
  const g = player.exercising.group;
  const lh = player.bones.LeftHand.getWorldPosition(_pv1);
  const rh = player.bones.RightHand.getWorldPosition(_pv2);
  const showBar = g === 'chest' || g === 'legs';
  player.propBar.visible = showBar;
  player.propDbL.visible = player.propDbR.visible = (g === 'arms');

  // המוט תמיד ישר, בציר ימין-שמאל של הדמות — כמו במציאות
  const rightAxis = _pv3.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const barQuat = new THREE.Quaternion().setFromUnitVectors(_X_AXIS, rightAxis);

  if (showBar) {
    if (g === 'legs') {
      // בסקוואט המוט על הגב העליון, בגובה הידיים שאוחזות בו — יורד יחד עם הגוף
      const neck = player.bones.Neck.getWorldPosition(_pv4);
      const gripY = (lh.y + rh.y) / 2 + 0.06;
      player.propBar.position.set(neck.x, gripY, neck.z);
    } else {
      // בבנץ' המוט בין שתי הידיים
      player.propBar.position.copy(lh).add(rh).multiplyScalar(0.5);
    }
    player.propBar.quaternion.copy(barQuat);
  }
  if (g === 'arms') {
    // המשקולת יושבת בכף היד — מעט אחרי פרק היד בכיוון האצבעות
    player.bones.LeftForeArm.getWorldPosition(_pv4);
    const lDir = lh.clone().sub(_pv4).normalize();
    player.propDbL.position.copy(lh).addScaledVector(lDir, 0.12);
    player.propDbL.quaternion.copy(barQuat);
    player.bones.RightForeArm.getWorldPosition(_pv4);
    const rDir = rh.clone().sub(_pv4).normalize();
    player.propDbR.position.copy(rh).addScaledVector(rDir, 0.12);
    player.propDbR.quaternion.copy(barQuat);
  }
}

// ---------- אפיית קליפים מרוטרגטים (חייל ← דמות אנושית) ----------
function bakeRetargetedClips(soldier, model) {
  const srcBones = {};
  soldier.scene.updateMatrixWorld(true);
  soldier.scene.traverse(o => {
    if (o.isBone) srcBones[o.name.replace(/^mixamorig:?/, '')] = o;
  });
  model.updateMatrixWorld(true);

  // סיבובים עולמיים במנח הבסיס של שני הריגים
  const srcBindW = {}, tgtBindW = {};
  for (const [n, b] of Object.entries(srcBones)) srcBindW[n] = b.getWorldQuaternion(new THREE.Quaternion());
  for (const [n, b] of Object.entries(player.bones)) tgtBindW[n] = b.getWorldQuaternion(new THREE.Quaternion());

  // היסט קבוע לכל עצם: הפרש מנחי הבסיס בעולם
  const offset = {};
  for (const n of Object.keys(player.bones)) {
    if (srcBindW[n]) offset[n] = srcBindW[n].clone().invert().multiply(tgtBindW[n]);
  }

  // תיקון כיוון גלובלי: אם ריג המקור פונה לכיוון אחר (למשל ‎-Z‎ מול ‎+Z‎),
  // מיישרים לפי מיקום רגל שמאל בעולם בשני הריגים
  const srcL = srcBones.LeftUpLeg.getWorldPosition(new THREE.Vector3());
  const tgtL = player.bones.LeftUpLeg.getWorldPosition(new THREE.Vector3());
  const yawSrc = Math.atan2(srcL.x, srcL.z);
  const yawTgt = Math.atan2(tgtL.x, tgtL.z);
  let yawDiff = yawTgt - yawSrc;
  // מעגלים ל-90° הקרוב (הבדלי קונבנציה הם תמיד רבעי סיבוב)
  yawDiff = Math.round(yawDiff / (Math.PI / 2)) * (Math.PI / 2);
  const qCorr = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawDiff);

  // סדר הורה-לפני-ילד של עצמות היעד
  const order = [];
  model.traverse(o => { if (o.isBone) order.push(o); });

  // יחס גבהים להעברת מיקום האגן (בופ הליכה, ירידה בסקוואט של הקליפ)
  const srcHipsY = srcBones.Hips.getWorldPosition(new THREE.Vector3()).y || 1;
  const tgtHipsY = player.bones.Hips.getWorldPosition(new THREE.Vector3()).y || 1;
  const posScale = tgtHipsY / srcHipsY;

  const mixerSrc = new THREE.AnimationMixer(soldier.scene);
  const FPS = 30;
  const clips = {};
  const _w = new THREE.Quaternion(), _p = new THREE.Quaternion(), _v = new THREE.Vector3();

  for (const clip of soldier.animations) {
    mixerSrc.stopAllAction();
    const action = mixerSrc.clipAction(clip);
    action.reset().play();

    const frames = Math.max(2, Math.round(clip.duration * FPS) + 1);
    const times = new Float32Array(frames);
    const values = {};
    for (const b of order) if (offset[b.name]) values[b.name] = new Float32Array(frames * 4);
    const hipPos = new Float32Array(frames * 3);

    const worldQ = new Map();
    for (let f = 0; f < frames; f++) {
      const t = Math.min(clip.duration - 1e-4, f / FPS);
      mixerSrc.setTime(t);
      soldier.scene.updateMatrixWorld(true);
      times[f] = f / FPS;

      for (const b of order) {
        const n = b.name;
        const parentQ = (b.parent && b.parent.isBone) ? worldQ.get(b.parent) : _p.identity();
        let local;
        if (values[n] && !/Thumb|Index|Middle|Ring|Pinky/.test(n)) {
          // העתקת הסיבוב העולמי (עם תיקון כיוון גלובלי) — שני הריגים באותה קונבנציית Mixamo
          srcBones[n].getWorldQuaternion(_w);
          _w.premultiply(qCorr);
          local = parentQ.clone().invert().multiply(_w);
          local.toArray(values[n], f * 4);
        } else {
          local = (player.bindPose[n] || b.quaternion).clone();
        }
        worldQ.set(b, parentQ.clone().multiply(local));
      }

      srcBones.Hips.getWorldPosition(_v).multiplyScalar(posScale).applyQuaternion(qCorr);
      hipPos[f * 3] = _v.x; hipPos[f * 3 + 1] = _v.y; hipPos[f * 3 + 2] = _v.z;
    }

    const tracks = [];
    for (const [n, arr] of Object.entries(values)) {
      // רציפות קווטרניונים: מונע היפוכי סימן בין פריימים (איברים שמסתובבים "בדרך הארוכה")
      for (let f = 1; f < frames; f++) {
        const i = f * 4, j = (f - 1) * 4;
        const dot = arr[i] * arr[j] + arr[i + 1] * arr[j + 1] + arr[i + 2] * arr[j + 2] + arr[i + 3] * arr[j + 3];
        if (dot < 0) { arr[i] *= -1; arr[i + 1] *= -1; arr[i + 2] *= -1; arr[i + 3] *= -1; }
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(n + '.quaternion', times, arr));
    }
    tracks.push(new THREE.VectorKeyframeTrack('Hips.position', times, hipPos));
    clips[clip.name] = new THREE.AnimationClip(clip.name, clip.duration, tracks);
  }
  mixerSrc.stopAllAction();
  return clips;
}

let currentAction = null;
function playAction(name, fade = 0.25) {
  const a = player.actions[name];
  if (!a || currentAction === name) return;
  const prev = player.actions[currentAction];
  a.reset().play();
  if (prev) { a.crossFadeFrom(prev, fade, true); }
  currentAction = name;
}

// ---------- גדילת שרירים: ניפוח קודקודים לפי משקלי עור (morph targets) ----------
// לכל קבוצת שרירים נבנה morph target שמזיז קודקודים החוצה לאורך הנורמל,
// במשקל לפי כמה הקודקוד שייך לעצמות של אותה קבוצה. בלי לגעת בשלד = בלי עיוותים.
const MUSCLE_GROUP_BONES = {
  arms:  ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm'],
  chest: ['Spine2', 'LeftShoulder', 'RightShoulder'],
  legs:  ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg'],
  core:  ['Spine', 'Spine1', 'Hips'],
};
const MUSCLE_ORDER = ['arms', 'chest', 'legs', 'core'];
const MUSCLE_STRENGTH = { arms: 0.042, chest: 0.05, legs: 0.04, core: 0.024 }; // מטרים בניפוח מלא

function buildMuscleMorphs(model) {
  player.morphMeshes = [];
  model.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const si = geo.attributes.skinIndex;
    const sw = geo.attributes.skinWeight;
    if (!pos || !nor || !si || !sw) return;

    // מיפוי אינדקס עצם ← קבוצת שרירים
    const boneGroup = mesh.skeleton.bones.map(b => {
      for (const g of MUSCLE_ORDER) {
        if (MUSCLE_GROUP_BONES[g].includes(b.name)) return g;
      }
      return null;
    });

    // מוחקים blendshapes מקוריים של הפנים (מתנגשים במספר ה-morphs)
    delete geo.morphAttributes.normal;
    delete geo.morphAttributes.color;
    geo.morphAttributes.position = [];
    geo.morphTargetsRelative = true;
    mesh.morphTargetInfluences = [];
    mesh.morphTargetDictionary = {};

    for (const g of MUSCLE_ORDER) {
      const arr = new Float32Array(pos.count * 3);
      const s = MUSCLE_STRENGTH[g];
      for (let v = 0; v < pos.count; v++) {
        let w = 0;
        for (let k = 0; k < 4; k++) {
          const bi = si.getComponent(v, k);
          if (boneGroup[bi] === g) w += sw.getComponent(v, k);
        }
        if (w > 0) {
          arr[v * 3]     = nor.getX(v) * w * s;
          arr[v * 3 + 1] = nor.getY(v) * w * s;
          arr[v * 3 + 2] = nor.getZ(v) * w * s;
        }
      }
      geo.morphAttributes.position.push(new THREE.BufferAttribute(arr, 3));
    }
    mesh.updateMorphTargets();
    player.morphMeshes.push(mesh);
  });
}

export function applyMuscles() {
  if (!player.morphMeshes) return;
  // גדילה רציפה — כל חזרה מוסיפה קצת נפח. מתחילים שחיף (-0.35) עד ניפוח מלא (1)
  const lv = g => Math.min(50, Math.sqrt(state.muscles[g] / 10)) / 50; // 0..1
  for (const mesh of player.morphMeshes) {
    MUSCLE_ORDER.forEach((g, i) => {
      mesh.morphTargetInfluences[i] = -0.35 + lv(g) * 1.35;
    });
  }
}

export function applyOutfit() {
  const outfit = OUTFITS[state.outfit] || OUTFITS[0];
  const tint = new THREE.Color(outfit.tint);
  for (const m of player.materials) {
    m.color.copy(m.baseColor).multiply(tint);
    if (state.outfit === 0) {
      m.emissive.setRGB(0, 0, 0);
    } else {
      // זוהר עדין כדי שהצבע ייראה גם על בגדים כהים
      m.emissive.copy(tint).multiplyScalar(0.22);
    }
    if (outfit.shiny) { m.metalness = 0.65; m.roughness = 0.35; }
    else { m.metalness = 0; m.roughness = 0.9; }
  }
}

// ---------- סיבוב עצם סביב ציר עולמי (עמיד לכל ריג) ----------
const _q = new THREE.Quaternion();
const _axis = new THREE.Vector3();
function rotW(bone, axisWorld, angle) {
  if (!bone || !bone.parent) return;
  bone.parent.updateWorldMatrix(true, false);
  const parentWorldQ = bone.parent.getWorldQuaternion(_q.clone());
  _axis.copy(axisWorld).applyQuaternion(parentWorldQ.clone().invert()).normalize();
  bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(_axis, angle));
}

// צירים בעולם יחסית לכיוון שהדמות פונה אליו
function charAxes() {
  const yaw = player.yaw;
  return {
    fwd: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)),
    right: new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)),
    up: new THREE.Vector3(0, 1, 0),
  };
}

// ---------- תנוחות תרגילים (a = 0 מנוחה, 1 כיווץ מלא) ----------
// הבסיס הוא מנח A-pose של הדמות (ידיים ~45° למטה), מנוגן ע"י המיקסר.
// צירים כוילו מול המודל בפועל: כתף = ציר עולם קדימה; מרפק/ברך = X מקומי (שמאל שלילי, ימין חיובי; רגליים: שתיהן שלילי קדימה)
function poseArmsDown(ax, amount = 0.55) {
  const B = player.bones;
  rotW(B.LeftArm, ax.fwd, -amount);
  rotW(B.RightArm, ax.fwd, amount);
}

const _gv1 = new THREE.Vector3(), _gv2 = new THREE.Vector3();

// סגירת האצבעות לאגרוף אוחז — כמו אחיזה אמיתית של מוט/משקולת
function gripHands(curl = 1.0) {
  const B = player.bones;
  // ציר הכיפוף האמיתי של האצבעות נמדד: rotateX חיובי בשתי הידיים
  for (const side of ['Left', 'Right']) {
    for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) {
      for (let j = 1; j <= 3; j++) {
        const b = B[`${side}Hand${f}${j}`];
        if (b) b.rotateX(curl);
      }
    }
    const t2 = B[`${side}HandThumb2`], t3 = B[`${side}HandThumb3`];
    if (t2) t2.rotateX(curl * 0.35);
    if (t3) t3.rotateX(curl * 0.35);
  }
}

// כל התנוחות בנויות לפי הצורה האמיתית של התרגילים, עם סיבובים סביב צירי עולם
// (rotW) — גיאומטריה אמיתית שלא תלויה בפיתולים פנימיים של השלד.
const EXERCISE_POSES = {
  // כפיפות מרפק — עמידה, זרועות צמודות, האמה עולה קדימה-מעלה במישור הגוף
  arms(a, ax) {
    const B = player.bones;
    poseArmsDown(ax, 0.55);
    const flex = 0.2 + a * 1.55;
    rotW(B.LeftForeArm, ax.right, -flex);
    rotW(B.RightForeArm, ax.right, -flex);
    rotW(B.Spine1, ax.right, a * 0.05);
    gripHands(1.05);  // אחיזת משקולות (סופינציה — כף למעלה)
  },
  // לחיצת חזה — שכיבה על הספסל, מוט יורד לחזה ונדחף לאנכי מלא
  chest(a, ax) {
    const B = player.bones;
    // שכיבה: גוף אופקי על הספסל
    rotW(B.Hips, ax.right, -Math.PI / 2);
    B.Hips.position.y = 0.62;
    // רגליים יורדות מקצה הספסל, כפות רגליים לרצפה (כויל אמפירית)
    B.LeftUpLeg.rotateX(-1.0);
    B.RightUpLeg.rotateX(-1.0);
    B.LeftLeg.rotateX(0.5);
    B.RightLeg.rotateX(0.5);
    B.LeftFoot.rotateX(-0.25);
    B.RightFoot.rotateX(-0.25);
    rotW(B.Neck, ax.right, -0.4);
    // זרועות (כויל אמפירית): בתחתית מרפקים כפופים והמוט מעל אמצע החזה,
    // בדחיפה הידיים מתיישרות לאנכי מעל הכתפיים — כמו בנץ' אמיתי
    rotW(B.LeftArm, ax.fwd, -0.3);   // הצרת המרווח — ידיים מעל הגוף
    rotW(B.RightArm, ax.fwd, 0.3);
    const raise = -(1.5 - a * 0.75);
    rotW(B.LeftArm, ax.right, raise);
    rotW(B.RightArm, ax.right, raise);
    const bend = -a * 1.05;
    rotW(B.LeftForeArm, ax.right, bend);
    rotW(B.RightForeArm, ax.right, bend);
    gripHands(1.0);  // אחיזת מוט (פרונציה)
  },
  // סקוואט — מוט על הכתפיים, ידיים אוחזות רחב, ירידה עמוקה
  legs(a, ax) {
    const B = player.bones;
    // אחיזת high-bar אמיתית: ידיים צמודות לכתפיים על המוט, מרפקים מצביעים מטה
    rotW(B.LeftArm, ax.fwd, -0.42);
    rotW(B.RightArm, ax.fwd, 0.42);
    rotW(B.LeftArm, ax.right, 0.42);
    rotW(B.RightArm, ax.right, 0.42);
    rotW(B.LeftForeArm, ax.right, -2.45);
    rotW(B.RightForeArm, ax.right, -2.45);
    gripHands(1.0);  // אחיזת המוט על הטרפזים
    // רגליים — ירידה עמוקה (כויל, עובד)
    // רגליים בצירי עולם (כמו בהליכה, שם זה מוכח): ירך קדימה, ברך נסגרת אחורה
    rotW(B.LeftUpLeg, ax.right, -a * 1.15);
    rotW(B.RightUpLeg, ax.right, -a * 1.15);
    rotW(B.LeftLeg, ax.right, a * 1.6);
    rotW(B.RightLeg, ax.right, a * 1.6);
    rotW(B.LeftFoot, ax.right, -a * 0.45);
    rotW(B.RightFoot, ax.right, -a * 0.45);
    rotW(B.Spine, ax.right, a * 0.22);
    const hips = B.Hips;
    if (hips) {
      hips.position.y -= hipDrop() * a * 0.34;
      // הצמדה מדויקת לרצפה: מודדים כמה אצבעות הרגליים חדרו ומרימים בדיוק בכמות הזאת
      const t1 = B.LeftToeBase.getWorldPosition(_gv1);
      const t2 = B.RightToeBase.getWorldPosition(_gv2);
      const pen = Math.min(t1.y, t2.y) - 0.035; // עובי הסוליה
      if (pen < 0) hips.position.y -= pen;
    }
  },
  // כפיפות בטן — שכיבה על המזרן, ברכיים כפופות, ידיים מאחורי הראש, הגו עולה
  core(a, ax) {
    const B = player.bones;
    // שכיבה על הרצפה (על המזרן)
    rotW(B.Hips, ax.right, -Math.PI / 2);
    B.Hips.position.y = 0.15;
    // ברכיים כפופות למעלה, כפות רגליים על הרצפה
    B.LeftUpLeg.rotateX(0.95);
    B.RightUpLeg.rotateX(0.95);
    B.LeftLeg.rotateX(-1.7);
    B.RightLeg.rotateX(-1.7);
    // ידיים מאחורי הראש: זרועות למעלה, מרפקים כפופים חזק — כפות ליד האוזניים
    rotW(B.LeftArm, ax.fwd, -0.15);
    rotW(B.RightArm, ax.fwd, 0.15);
    const reach = 0.5 + a * 0.95;
    rotW(B.LeftArm, ax.right, -reach);
    rotW(B.RightArm, ax.right, -reach);
    // הכיווץ: הגו והראש עולים לכיוון הברכיים
    rotW(B.Spine, ax.right, a * 0.55);
    rotW(B.Spine1, ax.right, a * 0.35);
    rotW(B.Spine2, ax.right, a * 0.25);
    rotW(B.Neck, ax.right, a * 0.15 - 0.25);
  },
  // ---------- מתח: תלייה על מוט קבוע (אחוזת החלומות, שלב ה) ----------
  // a=0 תלייה מלאה (זרועות ישרות), a=1 סנטר מעל המוט (מרפקים סגורים).
  // כפות הידיים חייבות להישאר על המוט לאורך כל התרגיל — לכן בונים את הפוזה
  // ואז מודדים את מיקום כפות הידיים בעולם ומתקנים את Hips בדיוק בהפרש (כמו הצמדת
  // כף הרגל לרצפה בסקוואט, רק בשלושת הצירים).
  pullup(a, ax) {
    const B = player.bones;
    // כתפיים כמעט אנכיות לגמרי לאורך כל התרגיל (אחיזה — הכתף לא זזה הרבה, המרפק עושה את העבודה)
    const raise = -(2.55 - a * 0.15);
    rotW(B.LeftArm, ax.fwd, -0.14);   // מרווח אחיזה — רחב יותר מכתפיים
    rotW(B.RightArm, ax.fwd, 0.14);
    rotW(B.LeftArm, ax.right, raise);
    rotW(B.RightArm, ax.right, raise);
    const bend = -(0.12 + a * 2.2);
    rotW(B.LeftForeArm, ax.right, bend);
    rotW(B.RightForeArm, ax.right, bend);
    gripHands(1.1);
    // רגליים רפויות, מעט כפופות (תלייה חופשית)
    rotW(B.LeftUpLeg, ax.right, -0.12 - a * 0.06);
    rotW(B.RightUpLeg, ax.right, -0.12 - a * 0.06);
    rotW(B.LeftLeg, ax.right, 0.35 + a * 0.18);
    rotW(B.RightLeg, ax.right, 0.35 + a * 0.18);
    rotW(B.Spine, ax.right, a * 0.14);
    rotW(B.Neck, ax.right, -a * 0.15);

    const barPos = player.exercising && player.exercising.barPos;
    if (barPos) {
      const lh = B.LeftHand.getWorldPosition(_gv1);
      const rh = B.RightHand.getWorldPosition(_gv2);
      const midX = (lh.x + rh.x) / 2, midY = (lh.y + rh.y) / 2, midZ = (lh.z + rh.z) / 2;
      const dx = barPos.x - midX, dz = barPos.z - midZ;
      // הפרש העולם מומר למרחב המקומי של הדמות (מסתובבת רק סביב Y) לפי ax.right/ax.fwd
      const localRight = dx * ax.right.x + dz * ax.right.z;
      const localFwd = dx * ax.fwd.x + dz * ax.fwd.z;
      B.Hips.position.x += localRight;
      B.Hips.position.z += localFwd;
      B.Hips.position.y += (barPos.y - midY);
    }
  },
  // ---------- שק אגרוף: עמידת אגרוף, אגרוף ישר לסירוגין ----------
  bag(a, ax) {
    const B = player.bones;
    // עמידת אגרוף: רגל שמאל קדימה, ברכיים קפיציות, אגרופים בגארד ליד הסנטר
    rotW(B.Hips, ax.up, 0.14);
    rotW(B.LeftUpLeg, ax.right, -0.4);
    rotW(B.RightUpLeg, ax.right, 0.12);
    rotW(B.LeftLeg, ax.right, 0.6);
    rotW(B.RightLeg, ax.right, 0.42);
    rotW(B.LeftArm, ax.fwd, -0.38);
    rotW(B.RightArm, ax.fwd, 0.38);
    rotW(B.LeftArm, ax.right, -0.95);
    rotW(B.RightArm, ax.right, -0.95);
    rotW(B.LeftForeArm, ax.right, -1.9);
    rotW(B.RightForeArm, ax.right, -1.9);
    gripHands(1.0);

    // כל חזרה = אגרוף ישר לסירוגין שמאל/ימין — לפי repIndex (עולה ב-doRep בכל פגיעה)
    // כויל ע"י מדידת מרחק אגרוף-שק בפלייוורייט: הכתף ממשיכה באותו כיוון כמו הגארד
    // (עוד הרמה, לא ביטול שלה), המרפק נפתח (מתיישר) קדימה בהרבה, וסיבוב-גו קטן בלבד.
    const punchLeft = (player.repIndex % 2 === 1);
    const arm = punchLeft ? 'Left' : 'Right';
    rotW(B[arm + 'Arm'], ax.right, -a * 0.9);
    rotW(B[arm + 'ForeArm'], ax.right, a * 2.5);
    // סיבוב קל של הגו לתוך המכה (רק תבלין ויזואלי — לא לחרוג, פוגע בהישג האגרוף)
    const twist = punchLeft ? a * 0.05 : -a * 0.05;
    rotW(B.Spine, ax.up, twist);
    rotW(B.Spine1, ax.up, twist * 0.7);
  },
  // ---------- הליכון: ריצה במקום — לולאת צעדים רציפה מבוססת זמן-אמת ----------
  treadmill(a, ax) {
    const B = player.bones;
    const speedBoost = 1 + a * 0.6; // חזרה מוסיפה פרץ מהירות קצר
    const cadence = 2.7 * speedBoost;
    const t = (performance.now() / 1000) * cadence;
    const phase = t % 1;
    const legPhaseL = phase, legPhaseR = (phase + 0.5) % 1;
    for (const side of ['Left', 'Right']) {
      const ph = side === 'Left' ? legPhaseL : legPhaseR;
      const inSwing = ph < 0.5;
      const hipSwing = Math.sin(ph * 2 * Math.PI) * 0.6;
      const kneeBend = inSwing ? (0.25 + 1.05 * Math.sin(ph * Math.PI * 2)) : 0.15;
      rotW(B[side + 'UpLeg'], ax.right, -hipSwing);
      B[side + 'Leg'].rotateX(-Math.max(0.1, kneeBend));
      B[side + 'Foot'].rotateX(inSwing ? -0.28 : 0.06);
    }
    // ידיים בתנופת ריצה — נגדי לרגליים
    const armPhaseL = legPhaseR;
    const swL = Math.sin(armPhaseL * 2 * Math.PI) * 0.55;
    rotW(B.LeftArm, ax.fwd, -0.5);
    rotW(B.RightArm, ax.fwd, 0.5);
    rotW(B.LeftArm, ax.right, swL * 0.6);
    rotW(B.RightArm, ax.right, -swL * 0.6);
    rotW(B.LeftForeArm, ax.right, -1.3);
    rotW(B.RightForeArm, ax.right, -1.3);
    rotW(B.Spine, ax.right, 0.09);
    rotW(B.Hips, ax.up, Math.sin(phase * 2 * Math.PI) * 0.05);

    // הרמת האגן לגובה משטח ההליכון (השחקן עומד על החגורה, לא על הרצפה)
    B.Hips.position.y += TREADMILL_BELT_HEIGHT;
    // מדידה-ותיקון: הרגליים לא חודרות את החגורה (כמו הצמדת הרגל לרצפה בסקוואט)
    const t1 = B.LeftToeBase.getWorldPosition(_gv1);
    const t2 = B.RightToeBase.getWorldPosition(_gv2);
    const pen = Math.min(t1.y, t2.y) - TREADMILL_BELT_HEIGHT - 0.035;
    if (pen < 0) B.Hips.position.y -= pen;
  },
  // ---------- אימון שחייה: שחיית חתירה בשכיבה אופקית (בבריכה — שלב האינטגרציה) ----------
  swim(a, ax) {
    const B = player.bones;
    // גוף אופקי, פנים למטה (הפוך מ-chest ששם הגב למעלה)
    rotW(B.Hips, ax.right, Math.PI / 2);
    // גובה הציפה נגזר מפני המים האמיתיים של הבריכה (waterY, מועבר מה-interactable
    // דרך startExercise) — אותה נוסחה בדיוק כמו בשחייה חופשית (locomotion.js updateSwim),
    // כדי שהגוף יצוף במים כמו בשחייה חופשית ולא ב"כיול אוויר" ישן.
    B.Hips.position.y = (player.exercising && player.exercising.waterY != null)
      ? player.exercising.waterY - SWIM_HIP_SUBMERGE - player.pos.y
      : 1.05; // גיבוי: אם משום מה אין waterY (לא אמור לקרות), נשארים בכיול הישן
    // הרמת בית-החזה מעל המים — אותה נוסחה בדיוק שאומתה בשחייה חופשית (locomotion.js
    // updateSwim, שורות ~463-466): סימן שלילי סביב ax.right בעמוד השדרה *ובצוואר* —
    // בלעדיה (או עם סימן חיובי בצוואר) הראש נשאר מתחת למים, כפי שתועד שם.
    rotW(B.Spine, ax.right, -0.14);
    rotW(B.Spine1, ax.right, -0.16);
    rotW(B.Spine2, ax.right, -0.14);
    // רגליים ישרות עם בעיטות פלאטר קטנות (מחזור מהיר, בלתי תלוי ב-a)
    const kickT = (performance.now() / 1000) * 2.4;
    const kickL = Math.sin(kickT * 2 * Math.PI) * 0.18;
    const kickR = Math.sin(kickT * 2 * Math.PI + Math.PI) * 0.18;
    rotW(B.LeftUpLeg, ax.right, kickL);
    rotW(B.RightUpLeg, ax.right, kickR);
    B.LeftLeg.rotateX(-0.12);
    B.RightLeg.rotateX(-0.12);
    // זרועות: מחזור חתירה מלא (טחנת-רוח סביב ax.right) — a מדגיש את שלב המשיכה
    const strokeT = (performance.now() / 1000) * 1.1;
    const phaseL = strokeT % 1, phaseR = (strokeT + 0.5) % 1;
    for (const side of ['Left', 'Right']) {
      const ph = side === 'Left' ? phaseL : phaseR;
      const pullPhase = ph < 0.55;
      const ang = ph * Math.PI * 2;
      rotW(B[side + 'Arm'], ax.right, -ang + Math.PI / 2);
      rotW(B[side + 'Arm'], ax.fwd, (side === 'Left' ? -1 : 1) * 0.18);
      const elbowBend = pullPhase ? (0.9 + a * 0.5) : 0.25;
      rotW(B[side + 'ForeArm'], ax.right, -elbowBend);
    }
    gripHands(0.3);
    rotW(B.Neck, ax.right, -0.32); // ראש מורם מעל המים לנשימה (סימן שלילי — ר' הערת כיול למעלה)
  },
};

let _hipRestY = null;
function hipDrop() {
  if (_hipRestY === null && player.bones.Hips) _hipRestY = Math.abs(player.bones.Hips.position.y) || 1;
  return _hipRestY || 1;
}

// ---------- כניסה/יציאה מאימון ----------
export function startExercise(interactable) {
  const targetPos = interactable.standPos.clone();
  let targetYaw = interactable.faceYaw + Math.PI; // הגב למכשיר הקיר, הפנים לחדר (למצלמה)
  const FACE_EQUIPMENT_GROUPS = ['chest', 'legs', 'core', 'pullup', 'bag', 'treadmill', 'swim'];
  if (FACE_EQUIPMENT_GROUPS.includes(interactable.group)) {
    targetYaw = interactable.faceYaw; // שכיבה/עמידה/תלייה בכיוון המכשיר
  }
  player.exercising = {
    group: interactable.group,
    returnPos: interactable.pos.clone(),
    hiddenProps: interactable.takeableProps || [],
    barPos: interactable.barPos || null,     // מתח: מיקום העולם הקבוע של המוט
    bagRef: interactable.bagRef || null,      // שק אגרוף: ה-pivot המתנדנד
    waterY: interactable.waterY ?? null,      // אימון שחייה: גובה פני המים האמיתי של הבריכה הזו
  };
  // מסתירים את המשקולות/מוט "הניתנים ללקיחה" על המעמד — במקומם מופיעים props אמיתיים בידי השחקן
  for (const p of player.exercising.hiddenProps) p.visible = false;
  player.exercisePose = 0;
  player.repIndex = 0;
  player.repPhase = 'idle';
  player.repHoldTimer = 0;
  // עוצרים את המיקסר — התנוחה נבנית ידנית ממנח הבסיס כל פריים
  player.mixer.stopAllAction();
  currentAction = null;
  // מעבר חלק קצר למקום העמידה במקום טלפורט מיידי
  startTransition(targetPos, targetYaw, 0.35);
}

export function stopExercise(world) {
  if (!player.exercising) return;
  // מחזירים לתצוגה את המשקולות/מוט שהוסתרו על המעמד
  for (const p of player.exercising.hiddenProps || []) p.visible = true;
  // שק אגרוף: מאפסים את הנדנוד כדי שלא יישאר תקוע בזווית באמצע יציאה מוקדמת
  if (player.exercising.bagRef) { player.exercising.bagRef.rotation.x = 0; player.bagSwing = { angle: 0, vel: 0 }; }
  // חוזרים לנקודת עמידה בטוחה (לא בתוך הספסל/מכשיר) — אם התפוס, מחפשים נקודה פנויה קרובה
  let target = player.exercising.returnPos ? player.exercising.returnPos.clone() : player.pos.clone();
  if (world) target = findSafeReturnPoint(target, world);
  const fromYaw = player.yaw;
  player.exercising = null;
  resetToBind();
  if (player.propBar) { player.propBar.visible = false; player.propDbL.visible = false; player.propDbR.visible = false; }
  playAction('Idle', 0.2);
  // מעבר חלק קצר בחזרה למקום העמידה במקום טלפורט מיידי
  startTransition(target, fromYaw, 0.35);
}

// איפוס כל העצמות למנח הבסיס (מונע הצטברות סיבובים)
function resetToBind() {
  for (const [name, b] of Object.entries(player.bones)) {
    b.quaternion.copy(player.bindPose[name]);
    b.position.copy(player.bindPos[name]);
  }
}

// משכי עלייה/השהיה/ירידה לכל תרגיל (שניות) — נבחרו כך שסך הזמן קרוב למקור,
// אבל בנויים כמצב-מכונה (rise→hold→fall) ולא כשעון שמתאפס — כך ש-exercisePose לעולם לא קופץ.
const REP_TIMING = {
  arms:  { rise: 0.22, hold: 0.08, fall: 0.30 },
  chest: { rise: 0.28, hold: 0.09, fall: 0.38 },
  legs:  { rise: 0.32, hold: 0.10, fall: 0.43 },
  core:  { rise: 0.26, hold: 0.09, fall: 0.35 },
  pullup:    { rise: 0.42, hold: 0.12, fall: 0.50 },
  bag:       { rise: 0.10, hold: 0.03, fall: 0.14 },
  treadmill: { rise: 0.18, hold: 0.05, fall: 0.22 },
  swim:      { rise: 0.30, hold: 0.08, fall: 0.35 },
};

// עקומת החלקה (smoothstep) — עלייה/ירידה חלקה במקום קו ישר/סינוס טהור
function smooth01(x) { return x * x * (3 - 2 * x); }

// חזרה אחת — נקראת מהמיני-משחק כשפוגעים. לא מאפסת שום שעון: אם חזרה חדשה מגיעה
// באמצע חזרה קיימת (למשל באמצע הירידה), פשוט עוברים למצב "עלייה" מהערך הנוכחי —
// exercisePose ממשיך ברציפות, בלי קפיצת תנוחה.
export function doRep() {
  player.repPhase = 'rise';
  player.repIndex++;
  // שק אגרוף: כל פגיעה נותנת דחיפה קפיצית לנדנוד השק (דעיכה מתבצעת בעדכון הפריים)
  if (player.exercising && player.exercising.group === 'bag' && player.exercising.bagRef) {
    if (!player.bagSwing) player.bagSwing = { angle: 0, vel: 0 };
    player.bagSwing.vel += 3.4;
  }
}

// ---------- עדכון פריים ----------
export function updatePlayer(dt, world, inputEnabled) {
  const m = player.model;
  if (!m) return;

  // קלט תנועה (משותף להליכה/ריצה ולשחייה) — לא נקרא בזמן תרגיל, בדיוק כמו קודם
  let ix = 0, iz = 0;
  if (inputEnabled && !player.exercising) {
    if (keys.KeyW || keys.ArrowUp) iz += 1;
    if (keys.KeyS || keys.ArrowDown) iz -= 1;
    if (keys.KeyA || keys.ArrowLeft) ix += 1;
    if (keys.KeyD || keys.ArrowRight) ix -= 1;
  }
  const wantRun = keys.ShiftLeft || keys.ShiftRight;
  const inputMoving = (ix !== 0 || iz !== 0);

  // ---------- מעבר חלק (כניסה/יציאה מתרגיל או מהבריכה) — טרם הגעה ליעד, לא זזים כרגיל ----------
  if (player.transition) {
    const tr = player.transition;
    tr.t += dt;
    const k = Math.min(1, tr.t / tr.duration);
    const e = smooth01(k);
    player.pos.lerpVectors(tr.fromPos, tr.toPos, e);
    let dyaw = tr.toYaw - tr.fromYaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    player.yaw = tr.fromYaw + dyaw * e;
    if (player.exercising) {
      // כבר בתנוחת התרגיל בזמן שההליכה למקום מסתיימת — נראה טבעי (כמו התיישבות למכשיר)
      resetToBind();
      const ax = charAxes();
      EXERCISE_POSES[player.exercising.group](player.exercisePose, ax);
      updateProps();
    } else if (player.swimming) {
      // כבר בתנוחת ציפה בזמן שהמעבר לתוך/מחוץ למים מסתיים — בלי תזוזה/קלט (move:false)
      resetToBind();
      updateSwim(player.loco, {
        player, bones: player.bones, dt, move: false,
        ix: 0, iz: 0, wantRun: false, inputMoving: false, camYaw: player.camYaw,
        poolBounds: player.swimming.swimBounds, waterY: player.swimming.waterY,
        pool: world && world.pool,
      });
    }
    m.position.copy(player.pos);
    m.rotation.y = player.yaw;
    if (k >= 1) player.transition = null;
    return;
  }

  if (player.exercising) {
    // מצב-מכונה rise→hold→fall — לעולם לא מאפס שעון, אז exercisePose תמיד רציף (בלי קפיצות)
    const T = REP_TIMING[player.exercising.group] || REP_TIMING.arms;
    switch (player.repPhase) {
      case 'rise': {
        player.exercisePose = Math.min(1, player.exercisePose + dt / T.rise);
        if (player.exercisePose >= 1) { player.repPhase = 'hold'; player.repHoldTimer = T.hold; }
        break;
      }
      case 'hold': {
        player.repHoldTimer -= dt;
        if (player.repHoldTimer <= 0) player.repPhase = 'fall';
        break;
      }
      case 'fall': {
        player.exercisePose = Math.max(0, player.exercisePose - dt / T.fall);
        if (player.exercisePose <= 0) player.repPhase = 'idle';
        break;
      }
      default: // idle — נחים בתנוחת מנוחה
        player.exercisePose = Math.max(0, player.exercisePose - dt * 2);
    }
    // מנח נבנה נקי ממנח הבסיס בכל פריים; עקומת החלקה על הערך התצוגתי (הרציף עצמו לעולם לא קופץ)
    resetToBind();
    const ax = charAxes();
    const visualPose = smooth01(player.exercisePose);
    if (player.debugPoseFn) player.debugPoseFn(player, rotW, ax);
    else EXERCISE_POSES[player.exercising.group](visualPose, ax);
    updateProps();
    // שק אגרוף: קפיץ-דעיכה של נדנוד השק, מתעדכן כל פריים ומוחל על ה-pivot בציוד
    if (player.exercising.group === 'bag' && player.exercising.bagRef) {
      if (!player.bagSwing) player.bagSwing = { angle: 0, vel: 0 };
      const sw = player.bagSwing;
      const k = 55, damp = 8.5;
      sw.vel += (-k * sw.angle - damp * sw.vel) * dt;
      sw.angle += sw.vel * dt;
      player.exercising.bagRef.rotation.x = sw.angle;
    }
  } else if (player.swimming) {
    // --- שחייה חופשית: WASD יחסית למצלמה, מוגבל לתחום הבריכה — locomotion.js updateSwim ---
    if (currentAction) { player.mixer.stopAllAction(); currentAction = null; }
    resetToBind();
    updateSwim(player.loco, {
      player, bones: player.bones, dt, move: true,
      ix, iz, wantRun, inputMoving, camYaw: player.camYaw,
      poolBounds: player.swimming.swimBounds, waterY: player.swimming.waterY,
      pool: world && world.pool,
    });
  } else {
    // --- תנועה חופשית: idle/הליכה/ריצה — מכונת המצבים ב-locomotion.js ---
    if (currentAction) { player.mixer.stopAllAction(); currentAction = null; }
    resetToBind();
    updateLocomotion(player.loco, {
      player, bones: player.bones, dt, world, moveWithCollisions,
      ix, iz, wantRun, inputMoving, camYaw: player.camYaw,
    });
  }

  m.position.copy(player.pos);
  m.rotation.y = player.yaw;
}

// ---------- כניסה/יציאה מהבריכה (שחייה חופשית) ----------
export function enterPool(it, world) {
  if (player.exercising || player.swimming) return;
  player.swimming = {
    swimBounds: it.swimBounds,
    waterY: it.waterY,
    dockPos: it.dockPos.clone(),
  };
  player.mixer.stopAllAction();
  currentAction = null;
  if (world && world.pool && world.pool.spawnRipple) world.pool.spawnRipple(it.entryPos, 1.4);
  startTransition(it.entryPos.clone(), it.entryYaw, 0.45);
}

export function exitPool(world) {
  if (!player.swimming) return;
  let target = player.swimming.dockPos ? player.swimming.dockPos.clone() : player.pos.clone();
  if (world) target = findSafeReturnPoint(target, world);
  const fromYaw = player.yaw;
  player.swimming = null;
  resetToBind();
  playAction('Idle', 0.2);
  startTransition(target, fromYaw, 0.4);
}

// ---------- מערכת התנגשויות: עיגול (רדיוס השחקן) מול AABB, עם דחיפה החוצה לפי חדירה מינימלית ----------
// מחליפה את הבדיקה הישנה (חסימת ציר-ציר + מעקף "insideNow" שאפשר לחצות קוליידרים).
// כמה איטרציות על כל הקוליידרים נותנות החלקה טבעית לאורך קירות ומונעות תקיעות בפינות.
const PLAYER_RADIUS = 0.3;

// דוחפת את pos (עצם {x,z}) החוצה מקוליידר c אם יש חדירה; מחזירה true אם הייתה חדירה
function pushOutOfCollider(pos, c, r) {
  const cx = Math.max(c.minX, Math.min(pos.x, c.maxX));
  const cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
  const dx = pos.x - cx, dz = pos.z - cz;
  const distSq = dx * dx + dz * dz;
  if (distSq >= r * r) return false;
  const dist = Math.sqrt(distSq);
  if (dist > 1e-5) {
    // מרכז העיגול מחוץ ל-AABB אך קרוב מדי — דוחפים לאורך הווקטור מנקודת המגע למרכז (זה שנותן החלקה לאורך קיר/פינה)
    const push = (r - dist) / dist;
    pos.x += dx * push;
    pos.z += dz * push;
  } else {
    // מרכז העיגול בתוך ה-AABB עצמו — דוחפים דרך הצלע הקרובה ביותר
    const penLeft = pos.x - c.minX, penRight = c.maxX - pos.x;
    const penTop = pos.z - c.minZ, penBottom = c.maxZ - pos.z;
    const minPen = Math.min(penLeft, penRight, penTop, penBottom);
    if (minPen === penLeft) pos.x = c.minX - r;
    else if (minPen === penRight) pos.x = c.maxX + r;
    else if (minPen === penTop) pos.z = c.minZ - r;
    else pos.z = c.maxZ + r;
  }
  return true;
}

function moveWithCollisions(nx, nz, world) {
  const { bounds, colliders } = world;
  const pos = { x: nx, z: nz };
  for (let iter = 0; iter < 3; iter++) {
    for (const c of colliders) pushOutOfCollider(pos, c, PLAYER_RADIUS);
    pos.x = Math.max(bounds.minX, Math.min(bounds.maxX, pos.x));
    pos.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, pos.z));
  }
  player.pos.x = pos.x; player.pos.z = pos.z;
}

// מחפשת נקודה פנויה קרובה אם הנקודה המבוקשת תקועה בתוך קוליידר (למשל returnPos אחרי תרגיל)
function findSafeReturnPoint(vec3, world) {
  const { bounds, colliders } = world;
  const pos = { x: vec3.x, z: vec3.z };
  const collidesAt = (p) => colliders.some(c => {
    const cx = Math.max(c.minX, Math.min(p.x, c.maxX));
    const cz = Math.max(c.minZ, Math.min(p.z, c.maxZ));
    const dx = p.x - cx, dz = p.z - cz;
    return dx * dx + dz * dz < PLAYER_RADIUS * PLAYER_RADIUS;
  });
  if (!collidesAt(pos)) return vec3.clone();
  for (let radius = 0.3; radius <= 2.4; radius += 0.3) {
    for (let a = 0; a < Math.PI * 2 - 1e-4; a += Math.PI / 8) {
      const p = {
        x: Math.max(bounds.minX, Math.min(bounds.maxX, pos.x + Math.cos(a) * radius)),
        z: Math.max(bounds.minZ, Math.min(bounds.maxZ, pos.z + Math.sin(a) * radius)),
      };
      if (!collidesAt(p)) return new THREE.Vector3(p.x, vec3.y, p.z);
    }
  }
  return vec3.clone(); // נפילה בטוחה: אין נקודה פנויה בסביבה הקרובה (לא אמור לקרות)
}

// מפעילה מעבר חלק (lerp) של מיקום+סיבוב לאורך duration שניות — משמש בכניסה/יציאה מתרגיל
function startTransition(toPos, toYaw, duration) {
  player.transition = {
    fromPos: player.pos.clone(), toPos: toPos.clone(),
    fromYaw: player.yaw, toYaw,
    t: 0, duration,
  };
}

// ---------- מצלמה ----------
export function updateCamera(camera, dt, world) {
  let dist = CAM_DIST, pitch = player.camPitch, yaw = player.camYaw;
  let targetYOverride = null;
  if (player.exercising) {
    // מצלמה קולנועית מהצד באימון (בתרגילי שכיבה — פרופיל מלא כדי לראות את התנועה)
    const grp = player.exercising.group;
    if (grp === 'chest' || grp === 'core') {
      dist = 3.2; pitch = 0.3;
      // בכפיפות בטן המצלמה מהצד השני — שלא תיחסם ע"י מתקן הסקוואט השכן
      yaw = player.yaw + Math.PI + (grp === 'chest' ? 1.25 : -1.25);
    } else if (grp === 'pullup') {
      // מהצד אך לא מיושר מדויק עם ציר המוט (שם ייראה "קצה" דק) — זווית 3/4 קלה
      dist = 2.5; pitch = 0.16; yaw = player.yaw + Math.PI / 2 - 0.55;
      targetYOverride = 1.65; // הגוף תלוי גבוה — נקודת המבט עולה יחד איתו
    } else if (grp === 'bag') {
      dist = 2.6; pitch = 0.2; yaw = player.yaw + Math.PI - 0.85; // 3/4 קדמי
    } else if (grp === 'treadmill') {
      dist = 2.6; pitch = 0.2; yaw = player.yaw + Math.PI / 2; // מהצד, צמוד
    } else if (grp === 'swim') {
      dist = 3.0; pitch = 0.5; yaw = player.yaw + Math.PI + 1.0; // מהצד מעט מלמעלה
      // בגובה הגוף האופקי — צריך לעקוב אחרי אותה נוסחת waterY כמו התנוחה עצמה (לא
      // ערך קבוע), אחרת המצלמה תסתכל לגובה הישן (1.05) בזמן שהגוף כבר צף בגובה המים האמיתי
      const wy = player.exercising.waterY;
      targetYOverride = (wy != null) ? (wy - SWIM_HIP_SUBMERGE - player.pos.y) : 1.05;
    } else {
      dist = 3.0; pitch = 0.15; yaw = player.yaw + Math.PI + 0.5;
    }
  } else if (player.swimming) {
    // בשחייה — מעט גבוהה יותר ומאחור, כדי שרואים את הדמות והמים יפה
    dist = CAM_DIST + 0.6;
    pitch = Math.max(player.camPitch, 0.42);
  }

  const targetY = targetYOverride !== null ? player.pos.y + targetYOverride : player.pos.y + (player.exercising ? 1.1 : 1.25);
  const lookAt = _camLook.set(player.pos.x, targetY, player.pos.z);

  let cx = lookAt.x - Math.sin(yaw) * Math.cos(pitch) * dist;
  let cz = lookAt.z - Math.cos(yaw) * Math.cos(pitch) * dist;
  let cy = lookAt.y + Math.sin(pitch) * dist + 0.25;

  // בפנים הבית → קלאמפ מדויק כמו קודם (לא לשנות התנהגות פנימית).
  // בחוץ → מצלמה חופשית, רק רצפה מינימלית + מניעת "ראייה דרך" קיר הבית.
  const houseRect = world && world.houseRect;
  const insideHouse = houseRect &&
    player.pos.x > houseRect.minX + 0.05 && player.pos.x < houseRect.maxX - 0.05 &&
    player.pos.z > houseRect.minZ + 0.05 && player.pos.z < houseRect.maxZ - 0.05;

  if (insideHouse) {
    const b = {
      minX: houseRect.minX + 0.35, maxX: houseRect.maxX - 0.35,
      minZ: houseRect.minZ + 0.35, maxZ: houseRect.maxZ - 0.35,
    };
    cx = Math.max(b.minX - 0.1, Math.min(b.maxX + 0.1, cx));
    cz = Math.max(b.minZ - 0.1, Math.min(b.maxZ + 0.1, cz));
    cy = Math.max(0.4, Math.min(world.roomSize.H - 0.15, cy));
  } else {
    cy = Math.max(0.4, cy);
    if (houseRect) {
      const dx = cx - lookAt.x, dz = cz - lookAt.z;
      const hit = rayRectFraction(lookAt.x, lookAt.z, dx, dz, houseRect);
      if (hit !== null && hit > 0 && hit < 1) {
        const frac = Math.max(0.08, hit - 0.06);
        cx = lookAt.x + dx * frac;
        cz = lookAt.z + dz * frac;
      }
    }
  }

  const target = _camTarget.set(cx, cy, cz);
  const k = player.exercising ? Math.min(1, dt * 3.5) : Math.min(1, dt * 14);
  camera.position.lerp(target, k);
  camera.lookAt(lookAt);
}

// וקטורים ממוחזרים למצלמה — קודם נוצרו שניים חדשים בכל פריים (60 הקצאות בשנייה לחינם)
const _camLook = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

// חיתוך קרן (מ-ox,oz בכיוון dx,dz) מול מלבן houseRect — מחזירה שבר 0..1 של המרחק
// שבו הקרן נכנסת למלבן (אם בכלל). משמש כדי שהמצלמה לא "תראה דרך" קיר הבית מבחוץ.
function rayRectFraction(ox, oz, dx, dz, rect) {
  let tmin = -Infinity, tmax = Infinity;
  if (Math.abs(dx) < 1e-6) {
    if (ox < rect.minX || ox > rect.maxX) return null;
  } else {
    let t1 = (rect.minX - ox) / dx, t2 = (rect.maxX - ox) / dx;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
  }
  if (Math.abs(dz) < 1e-6) {
    if (oz < rect.minZ || oz > rect.maxZ) return null;
  } else {
    let t1 = (rect.minZ - oz) / dz, t2 = (rect.maxZ - oz) / dz;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
  }
  if (tmax < tmin || tmax < 0 || tmin < 0) return null;
  return tmin;
}

export function onMouseMove(dx, dy) {
  const s = settings.sensitivity;
  player.camYaw -= dx * 0.0028 * s;
  player.camPitch = Math.max(-0.15, Math.min(1.1, player.camPitch + dy * 0.0022 * s));
}
