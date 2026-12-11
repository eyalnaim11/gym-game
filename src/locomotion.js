// ===== מערכת תנועה אנושית: idle / walk / run =====
// מכונת מצבים מודולרית (בעתיד יתווסף גם swim). כל רגל נשלטת ע"י IK דו-מפרקית
// (ירך-ברך-קרסול) שבשלב העמידה על הרצפה "נועלת" את מיקום העולם של כף הרגל —
// זה המנגנון שמונע החלקה על הרצפה (בניגוד לגרסה הקודמת שהייתה סינוס טהור).
import * as THREE from 'three';
import { sfx } from './audio.js';

// ---------- קבועים לכיוונון (שנו כאן אם צריך לכייל) ----------
export const WALK_SPEED = 2.2;
export const RUN_SPEED = 4.5;
const ACCEL = 12;                 // מ'/ש'² - האצה
const DECEL = 16;                 // מ'/ש'² - בלימה
const STEP_LEN_WALK = 0.72;       // מרחק צעד בודד (מ') בהליכה
const STEP_LEN_RUN = 0.95;         // מרחק צעד בודד (מ') בריצה — מוגבל ע"י אורך הרגל בפועל (~0.9מ')
const DUTY_WALK = 0.62;           // חלק מהמחזור שהרגל על הרצפה (הליכה)
const DUTY_RUN = 0.36;            // ריצה: זמן עמידה קצר יותר → יש רגע ריחוף
const STEP_HEIGHT_WALK = 0.045;   // גובה קשת הרגל בתנופה (הליכה)
const STEP_HEIGHT_RUN = 0.12;     // ריצה: קשת גבוהה יותר
const TURN_RATE_MAX = 5.2;        // רד'/ש - קצב סיבוב מקסימלי (לא הצמדה מיידית)
const TURN_RATE_MAX_STAND = 3.0;  // קצב סיבוב מקסימלי בעמידה (פנייה במקום איטית יותר)
const LEAN_TURN_K = 0.035;        // הטיית גוף (roll) לפי קצב סיבוב — גם בפנייה החדה ביותר (~5.2 רד'/ש) נשאר מתחת ל-~11°
const LEAN_FWD_RUN = 0.16;        // נטיית גוף קדימה בריצה
const LEAN_ACCEL_K = 0.02;        // נטייה קלה לפי תאוצה
const START_STOP_BLEND_T = 0.25;  // שניות למעבר idle<->תנועה
const ARM_ELBOW_WALK = 0.35, ARM_ELBOW_RUN = 1.55; // כיפוף מרפק (רד') ~90° בריצה
const KNEE_DIR = 1;               // כיוון כיפוף הברך ב-IK (נבדק ויזואלית; יתכן צורך להפוך ל-1-  אחרי בדיקה)
const FOOT_ANKLE_RANGE = 0.5;     // טווח סיבוב הקרסול (עקב→בהונות) רד'
const TOE_PUSH_RANGE = 0.55;      // סיבוב נוסף לבהונות בדחיפה

function clamp01(x) { return Math.max(0, Math.min(1, x)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smooth01(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
function frac1(x) { x = x % 1; return x < 0 ? x + 1 : x; }

// ---------- עותק מקומי של עזרי הסיבוב/צירים (זהים מתמטית לאלה שב-player.js) ----------
// כפילות מכוונת: כדי לא ליצור תלות מעגלית בין הקבצים ולא לגעת בקוד שכבר עובד.
const _q = new THREE.Quaternion();
const _axis = new THREE.Vector3();
function rotW(bone, axisWorld, angle) {
  if (!bone || !bone.parent) return;
  bone.parent.updateWorldMatrix(true, false);
  const parentWorldQ = bone.parent.getWorldQuaternion(_q.clone());
  _axis.copy(axisWorld).applyQuaternion(parentWorldQ.clone().invert()).normalize();
  bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(_axis, angle));
}
function charAxes(yaw) {
  return {
    fwd: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)),
    right: new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)),
    up: new THREE.Vector3(0, 1, 0),
  };
}

// ---------- IK דו-מפרקית במישור הסגיטלי (קדימה/למעלה) של הדמות ----------
// forwardDist: מרחק היעד קדימה מהירך (יכול להיות שלילי = מאחור)
// heightDrop: כמה היעד נמוך מהירך (חיובי = למטה, המקרה הרגיל)
// מחזיר { hipAngle, kneeBend }: hipAngle = זווית הירך מהאנך (חיובי=קדימה), kneeBend = כיפוף הברך (0=ישר)
function solveLegIK(L1, L2, forwardDist, heightDrop) {
  let dist = Math.sqrt(forwardDist * forwardDist + heightDrop * heightDrop);
  const maxReach = (L1 + L2) * 0.985;
  const minReach = Math.max(0.05, Math.abs(L1 - L2) + 0.02);
  if (dist > maxReach) dist = maxReach;
  if (dist < minReach) dist = minReach;
  const cosHip = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const hipToTarget = Math.acos(cosHip);
  const targetFromVertical = Math.atan2(forwardDist, Math.max(0.001, heightDrop));
  const hipAngle = targetFromVertical + KNEE_DIR * hipToTarget;
  const cosKnee = THREE.MathUtils.clamp((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1);
  const kneeBend = Math.PI - Math.acos(cosKnee);
  return { hipAngle, kneeBend };
}

// ---------- מדידת אורך ירך/שוק וגובה הקרסול פעם אחת מתוך העצמות (מנח הבסיס) ----------
// ankleHeight: גובה עצם כף הרגל מעל הרצפה כשהדמות עומדת זקופה — קריטי לחישוב הישג הרגל
// (בלעדיו heightDrop מחושב גדול מדי, וה-IK "נתקע" תמיד במתיחה מקסימלית).
function measureLegLengths(bones) {
  const hipL = bones.LeftUpLeg.getWorldPosition(new THREE.Vector3());
  const kneeL = bones.LeftLeg.getWorldPosition(new THREE.Vector3());
  const footL = bones.LeftFoot.getWorldPosition(new THREE.Vector3());
  return { L1: hipL.distanceTo(kneeL), L2: kneeL.distanceTo(footL), ankleHeight: footL.y, hipRestY: hipL.y };
}

// ---------- יצירת מצב תנועה חדש (נשמר על player.loco) ----------
export function createLocomotionState() {
  return {
    ready: false,
    L1: 0.42, L2: 0.44, ankleHeight: 0.1, hipRestY: 0.95,
    hipDrop: 0,           // הנמכת אגן מתקנת כשההישג הנדרש עולה על אורך הרגל (כמו ב-IK רגליים סטנדרטי)
    speed: 0,
    actualSpeed: 0,       // מהירות נמדדת בפועל (מתזוזת pos האמיתית) — מניעה את כל האנימציה הנראית לעין
    phase: 0,           // 0..1 פאזת מחזור מלאה (2 צעדים: שמאל+ימין)
    blend: 0,            // 0=עמידה, 1=תנועה מלאה
    turnVel: 0,           // קצב סיבוב מוחלק (רד'/ש)
    lean: 0,
    airborne: 0,          // 0..1 מידת "ריחוף" (שתי הרגליים באוויר, בריצה)
    legs: {
      Left: { anchor: null, wasStance: true },
      Right: { anchor: null, wasStance: true },
    },
    idleT: Math.random() * 10,
    weightTimer: 2 + Math.random() * 2,
    weightSide: 1,
    weightPhase: 0,
  };
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();

// ---------- עדכון פריים: תנועה + אנימציה שלמה (idle/walk/run) ----------
// deps: { player, bones, dt, world, moveWithCollisions, ix, iz, wantRun, inputMoving, camYaw }
export function updateLocomotion(loco, deps) {
  const { player, bones: B, dt, world, moveWithCollisions, ix, iz, wantRun, inputMoving, camYaw } = deps;

  if (!loco.ready) {
    const len = measureLegLengths(B);
    loco.L1 = len.L1; loco.L2 = len.L2;
    loco.ankleHeight = len.ankleHeight; loco.hipRestY = len.hipRestY;
    loco.ready = true;
  }

  // ---------- 1) האצה/בלימה הדרגתיות ----------
  const targetSpeed = inputMoving ? (wantRun ? RUN_SPEED : WALK_SPEED) : 0;
  const rate = targetSpeed > loco.speed ? ACCEL : DECEL;
  const dv = targetSpeed - loco.speed;
  const step = Math.sign(dv) * Math.min(Math.abs(dv), rate * dt);
  loco.speed += step;
  if (Math.abs(loco.speed) < 0.001) loco.speed = 0;

  // ---------- 2) פנייה: קצב סיבוב מוגבל (לא הצמדה מיידית) + הטיית גוף ----------
  let desiredYaw = player.yaw;
  if (inputMoving) desiredYaw = Math.atan2(ix, iz) + camYaw;
  const yawDiff = wrapAngle(desiredYaw - player.yaw);
  const maxTurn = (loco.speed > 0.15 ? TURN_RATE_MAX : TURN_RATE_MAX_STAND) * (0.5 + 0.5 * clamp01(loco.speed / WALK_SPEED));
  const turnStep = Math.max(-maxTurn * dt, Math.min(maxTurn * dt, yawDiff));
  const prevYaw = player.yaw;
  if (inputMoving) player.yaw += turnStep;
  const instantTurnRate = dt > 0 ? wrapAngle(player.yaw - prevYaw) / dt : 0;
  loco.turnVel += (instantTurnRate - loco.turnVel) * Math.min(1, dt * 10);

  // ---------- 3) הזזה בפועל (עם התנגשויות) ----------
  const prevX = player.pos.x, prevZ = player.pos.z;
  if (loco.speed > 0.01) {
    const moveYaw = player.yaw;
    const dist = loco.speed * dt;
    const nx = player.pos.x + Math.sin(moveYaw) * dist;
    const nz = player.pos.z + Math.cos(moveYaw) * dist;
    moveWithCollisions(nx, nz, world);
  }
  player.speed = loco.speed;
  player.moving = loco.speed > 0.05;

  // מהירות אמיתית (בפועל): כמה הדמות ממש זזה, לא כמה הקלט "מבקש" ממנה לזוז.
  // קריטי כשנתקעים בקיר/רהיט — loco.speed (מבוסס-קלט) נשאר גבוה, אבל בלי המדידה
  // הזאת האנימציה הייתה ממשיכה לנפנף ידיים/רגליים במקום כמו פסל בזמן שהגוף לא זז בפועל.
  // loco.speed משמש מכאן ואילך רק להזזה עצמה (מעלה) ולכיוון/קצב-פנייה (בסעיף 2) —
  // כל צורת ההליכה הנראית לעין (פאזה, נדנוד ידיים, bob, בלנד עמידה↔תנועה) מונעת ע"י actualSpeed.
  const instantActualSpeed = dt > 0 ? Math.hypot(player.pos.x - prevX, player.pos.z - prevZ) / dt : 0;
  loco.actualSpeed += (instantActualSpeed - loco.actualSpeed) * Math.min(1, dt * 10);
  if (loco.actualSpeed < 0.001) loco.actualSpeed = 0;

  // ---------- 4) בלנד עמידה↔תנועה (חלק, בלי קפיצת תנוחה) ----------
  const movingNow = loco.actualSpeed > 0.05;
  const blendTarget = movingNow ? 1 : 0;
  const blendRate = 1 / START_STOP_BLEND_T;
  loco.blend += Math.max(-blendRate * dt, Math.min(blendRate * dt, blendTarget - loco.blend));
  loco.blend = clamp01(loco.blend);

  const ax = charAxes(player.yaw);
  const runF = clamp01((loco.actualSpeed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED));
  const stepLen = lerp(STEP_LEN_WALK, STEP_LEN_RUN, runF);
  const duty = lerp(DUTY_WALK, DUTY_RUN, runF);
  const stepHeight = lerp(STEP_HEIGHT_WALK, STEP_HEIGHT_RUN, runF);

  // ---------- 5) קידום פאזת הצעד לפי מהירות בפועל (מונע החלקת רגליים + "ניפנוף פסל" בתקיעה) ----------
  // מחזור מלא (phase 0..1) = 2 צעדים (שמאל+ימין) => מרחק מחזור = 2*stepLen
  if (loco.actualSpeed > 0.01) {
    loco.phase = frac1(loco.phase + (loco.actualSpeed / (2 * stepLen)) * dt);
  }

  const hipWorldL = B.LeftUpLeg.getWorldPosition(_v1.clone());
  const hipWorldR = B.RightUpLeg.getWorldPosition(_v2.clone());

  let airborneAmt = 0;

  // --- מעבר 1: קביעת יעד כף הרגל לכל רגל וחישוב forwardDist/heightDrop "גולמיים" ---
  const legRaw = {};
  for (const side of ['Left', 'Right']) {
    const legState = loco.legs[side];
    const offset = side === 'Left' ? 0 : 0.5;
    const lambda = frac1(loco.phase + offset);
    const hipWorld = side === 'Left' ? hipWorldL : hipWorldR;
    const inStance = lambda < duty;

    if (legState.anchor === null) {
      // אתחול ראשוני: עוגן ניטרלי מתחת לירך, בגובה הקרסול הטבעי (לא הרצפה עצמה!)
      legState.anchor = hipWorld.clone();
      legState.anchor.y = loco.ankleHeight;
    }

    if (inStance) {
      if (!legState.wasStance) {
        // רגע נגיעת העקב — "נועלים" את העוגן במקומו הנוכחי (שנחזה בזמן התנופה)
        legState.anchor = legState.predicted ? legState.predicted.clone() : legState.anchor;
        if (loco.blend > 0.3) sfx.step();
      }
      legState.wasStance = true;
    } else {
      if (legState.wasStance) {
        // רגע עזיבת הרצפה — נקודת ההתחלה של קשת התנופה היא העוגן הקודם
        legState.liftoff = legState.anchor.clone();
        airborneAmt = Math.max(airborneAmt, 1);
      }
      legState.wasStance = false;
      // חיזוי מתמשך של נקודת הנחיתה הבאה (מתעדכן עם המהירות בפועל)
      const predicted = hipWorld.clone().addScaledVector(ax.fwd, stepLen * 0.55);
      predicted.y = loco.ankleHeight;
      legState.predicted = predicted;
    }

    // מיקום היעד הנוכחי של כף הרגל, בעולם
    let targetPos;
    let footClearance = 0;
    if (inStance) {
      targetPos = legState.anchor;
    } else {
      const swingT = clamp01((lambda - duty) / (1 - duty));
      const e = smooth01(swingT);
      targetPos = legState.liftoff.clone().lerp(legState.predicted, e);
      // קשת גובה (פרבולה) — שיא באמצע התנופה, לניקוי מהרצפה
      footClearance = Math.sin(Math.PI * swingT) * stepHeight;
    }

    // בלנד idle↔תנועה: ביציאה מעמידה, המטרה מתמזגת עם עמידה ניטרלית ישר מתחת לירך
    let forwardDist = ax.fwd.dot(_v3.copy(targetPos).sub(hipWorld));
    let heightDrop = hipWorld.y - (targetPos.y + footClearance);
    forwardDist = lerp(0, forwardDist, loco.blend);
    const neutralHeightDrop = hipWorld.y - loco.ankleHeight; // עמידה טבעית בגובה הירך הנוכחי
    heightDrop = lerp(neutralHeightDrop, heightDrop, loco.blend);

    legRaw[side] = { forwardDist, heightDrop, lambda, inStance, swingT: inStance ? 0 : clamp01((lambda - duty) / (1 - duty)) };
  }
  loco.airborne += (airborneAmt - loco.airborne) * Math.min(1, dt * 8);

  // --- 5.5) פיצוי-אגן: הרגליים של הדמות קצרות יחסית לגובה הירך שלה (פרופורציות מסוגננות) —
  // כשההישג הנדרש (forwardDist+heightDrop) עולה על אורך הרגל, מנמיכים את האגן (כמו ב-IK
  // רגליים סטנדרטי: הדמות "שוקעת" קצת כדי לאפשר את הצעד, בלי לנעול את הברך/למתוח יתר על המידה).
  const maxReach = (loco.L1 + loco.L2) * 0.985;
  let neededDrop = 0;
  for (const side of ['Left', 'Right']) {
    const { forwardDist, heightDrop } = legRaw[side];
    const rawDist = Math.hypot(forwardDist, heightDrop);
    if (rawDist > maxReach) {
      const allowedHeightDrop = Math.sqrt(Math.max(0, maxReach * maxReach - forwardDist * forwardDist));
      neededDrop = Math.max(neededDrop, heightDrop - allowedHeightDrop);
    }
  }
  const HIP_DROP_MAX = 0.27, HIP_DROP_RATE = 1.4; // מ' / מ'-לשנייה — תגובה חלקה, לא קפיצה
  loco.hipDrop += Math.max(-HIP_DROP_RATE * dt, Math.min(HIP_DROP_RATE * dt, neededDrop - loco.hipDrop));
  loco.hipDrop = Math.max(0, Math.min(HIP_DROP_MAX, loco.hipDrop));

  // --- מעבר 2: פתרון IK סופי (אחרי הנמכת האגן) והחלה על העצמות ---
  const sideSign = { Left: 1, Right: 1 };
  const legResult = {};
  for (const side of ['Left', 'Right']) {
    const raw = legRaw[side];
    const heightDrop = raw.heightDrop - loco.hipDrop;
    const { hipAngle, kneeBend } = solveLegIK(loco.L1, loco.L2, raw.forwardDist, heightDrop);
    legResult[side] = { hipAngle, kneeBend, lambda: raw.lambda, inStance: raw.inStance, swingT: raw.swingT };
  }
  for (const side of ['Left', 'Right']) {
    const r = legResult[side];
    const sign = sideSign[side];
    // מוסכמת הריג (כוילה בתרגילים): סיבוב שלילי סביב ax.right = ירך קדימה
    rotW(B[side + 'UpLeg'], ax.right, -sign * r.hipAngle);
    // מוסכמת הריג (נמדדה בכיולי התרגילים): כיפוף ברך = rotateX מקומי שלילי
    B[side + 'Leg'].rotateX(-r.kneeBend);

    // גלגול כף הרגל: עקב→שטוח→בהונות בעמידה; דורסיפלקציה קלה בתנופה לניקוי מהרצפה
    let ankle;
    if (r.inStance) {
      const stanceT = clamp01(r.lambda / duty);
      // -1 (עקב, תחילת עמידה) -> 0 (שטוח, אמצע) -> +1 (בהונות דוחפות, סוף עמידה)
      ankle = Math.sin((stanceT - 0.5) * Math.PI);
    } else {
      // בתנופה: כף רגל מעט מורמת (דורסיפלקציה) כדי לא לגרור על הרצפה
      ankle = -0.55 * Math.sin(Math.PI * r.swingT);
    }
    B[side + 'Foot'].rotateX(-ankle * FOOT_ANKLE_RANGE * loco.blend);
    const toe = r.inStance ? Math.max(0, ankle) : 0;
    if (B[side + 'ToeBase']) B[side + 'ToeBase'].rotateX(-toe * TOE_PUSH_RANGE * loco.blend);
  }

  // ---------- 7) אגן: תנודה אנכית פעמיים במחזור + סיבוב קל לכיוון הרגל המובילה ----------
  // (loco.hipDrop כאן חייב לזוז יחד עם מה שהונח בפתרון ה-IK למעלה — אחרת הרגליים "יחמיצו" את היעד)
  const bobPhase = loco.phase * 4 * Math.PI; // פעמיים לכל מחזור (2 צעדים)
  const bob = (0.5 - 0.5 * Math.cos(bobPhase)) * 0.028 * loco.blend + loco.airborne * 0.02;
  B.Hips.position.y -= bob + loco.hipDrop;
  const pelvisTwist = Math.sin(loco.phase * 2 * Math.PI) * 0.09 * loco.blend;
  rotW(B.Hips, ax.up, pelvisTwist);
  // נטייה צידית קלה לכיוון הרגל הנושאת (Right נושאת כשה-sin שלה חיובי בהתאמה לצד)
  const lateralTilt = Math.sin(loco.phase * 2 * Math.PI) * 0.035 * loco.blend;
  rotW(B.Hips, ax.fwd, lateralTilt);

  // ---------- 8) גו/כתפיים: סיבוב-נגד לאגן ----------
  const shoulderCounter = -pelvisTwist * 1.15;
  rotW(B.Spine, ax.up, shoulderCounter * 0.5);
  rotW(B.Spine1, ax.up, shoulderCounter * 0.35);
  rotW(B.Spine2, ax.up, shoulderCounter * 0.2);

  // ---------- 9) נטיית גוף: לתוך פנייה + קדימה בריצה + לפי תאוצה ----------
  const turnLean = -loco.turnVel * LEAN_TURN_K * clamp01(loco.speed / WALK_SPEED + 0.3);
  const runLean = LEAN_FWD_RUN * runF * loco.blend;
  const accelLean = -step / dt * LEAN_ACCEL_K;
  const targetLean = Math.max(-0.22, Math.min(0.22, turnLean + accelLean * 0.3)); // רשת ביטחון — לא נטייה קיצונית גם בקצוות
  loco.lean += (targetLean - loco.lean) * Math.min(1, dt * 6);
  rotW(B.Spine, ax.fwd, loco.lean);
  rotW(B.Spine1, ax.right, -runLean);
  rotW(B.Spine2, ax.right, -runLean * 0.6);

  // ---------- 10) ידיים: נדנוד נגדי לרגליים מהכתף, מרפק כפוף (יותר בריצה) ----------
  const armSwingBase = 0.42 + runF * 0.42;
  const armPhase = loco.phase * 2 * Math.PI;
  const sArm = Math.sin(armPhase) * loco.blend;
  // שמאל מתנדנד הפוך מרגל שמאל (כלומר בקצב הרגל הימנית) — נגדי קלאסי
  // 0.56 היה צמוד מדי לגוף — הוקטן ל-0.50 לפי בקשת המשתמש (רווח קטן ונראה טבעי)
  rotW(B.LeftArm, ax.fwd, -0.50);
  rotW(B.RightArm, ax.fwd, 0.50);
  rotW(B.LeftArm, ax.right, sArm * armSwingBase);
  rotW(B.RightArm, ax.right, -sArm * armSwingBase);
  const elbow = lerp(ARM_ELBOW_WALK, ARM_ELBOW_RUN, runF) * loco.blend + 0.1 * (1 - loco.blend);
  rotW(B.LeftForeArm, ax.right, -elbow);
  rotW(B.RightForeArm, ax.right, -elbow);
  // מעט "פנימה" (אדוקציה קלה) — נדנוד לא מישורי לגמרי, כמו הליכה טבעית
  rotW(B.LeftArm, ax.up, -Math.max(0, sArm) * 0.06 * runF);
  rotW(B.RightArm, ax.up, Math.max(0, -sArm) * 0.06 * runF);

  // ---------- 11) ראש: ייצוב — מפצה חלקית על תנודות הגו ----------
  const headCounter = -(shoulderCounter * 0.5 + loco.lean * 0.6);
  rotW(B.Head, ax.up, headCounter);
  rotW(B.Head, ax.fwd, -loco.lean * 0.5);

  // ---------- 12) idle: נשימה + העברת משקל איטית + מיקרו-תנועות ראש ----------
  if (loco.blend < 0.98) {
    const idleAmt = 1 - loco.blend;
    loco.idleT += dt;
    const breathe = Math.sin(loco.idleT * 1.5) * 0.018;
    rotW(B.Spine1, ax.right, breathe * 0.7 * idleAmt);
    rotW(B.Head, ax.right, breathe * 0.5 * idleAmt);
    loco.weightTimer -= dt;
    if (loco.weightTimer <= 0) {
      loco.weightSide *= -1;
      loco.weightTimer = 3.5 + Math.random() * 2.5;
    }
    loco.weightPhase += dt * 0.6;
    const weightShift = Math.sin(loco.weightPhase) * 0.02 * loco.weightSide;
    rotW(B.Hips, ax.fwd, weightShift * idleAmt);
    rotW(B.Hips, ax.up, weightShift * 0.4 * idleAmt);
    const microHead = Math.sin(loco.idleT * 0.35) * 0.03;
    rotW(B.Head, ax.up, microHead * idleAmt);
  }
}

// =====================================================================
// ===== מצב שחייה חופשית: תנועה על פני המים + חתירה פרוצדורלית (פריסטייל) =====
// פונקציה נפרדת מ-updateLocomotion (לא branch בתוכה) — כדי לא לגעת בקוד ההליכה
// שכבר עבר כיול/אימות ולא להסתכן בו. נקראת מ-player.js רק כש-player.swimming פעיל.
export const SWIM_SPEED = 1.6;
export const SWIM_FAST_SPEED = 2.4;
const SWIM_ACCEL = 3.2, SWIM_DECEL = 4.2;
const SWIM_TURN_RATE_MAX = 2.7;         // רד'/ש — פנייה איטית יותר מהליכה (גרר מים)
const STROKE_DIST = 1.35;               // מטרים למחזור חתירה מלא של זרוע אחת
const IDLE_SWIM_RATE = 0.16;            // מחזורי ציפה לשנייה כשעומדים במקום (לא שוחים)
export const SWIM_HIP_SUBMERGE = 0.10;  // כמה מתחת לפני המים מרכז הגוף (חצי שקוע) — ייצוא: player.js
                                         // צריך את אותו הערך בדיוק לתנוחת "אימון שחייה" (תחנה קבועה, לא שחייה חופשית)
const SWIM_BLEND_T = 0.4;               // שניות למעבר ציפה↔שחייה מלאה
const KICK_MULT = 3;                    // בעיטות רגליים למחזור זרוע אחד
const ARM_RECOVERY_BEND = 1.7, ARM_PULL_BEND = 0.35;
const SWIM_MARGIN = 0.35;               // מרחק מינימלי מדופן הבריכה (לא לחדור חזותית)

// דוחפת נקודה (עצם {x,z}) פנימה אל תוך תחום השחייה (עיגול או מלבן)
function clampToSwimBounds(pos, b, margin) {
  if (!b) return;
  if (b.shape === 'circle') {
    const dx = pos.x - b.cx, dz = pos.z - b.cz;
    const d = Math.hypot(dx, dz);
    const maxR = b.r - margin;
    if (d > maxR && d > 1e-6) {
      const k = maxR / d;
      pos.x = b.cx + dx * k;
      pos.z = b.cz + dz * k;
    }
  } else {
    pos.x = Math.max(b.minX + margin, Math.min(b.maxX - margin, pos.x));
    pos.z = Math.max(b.minZ + margin, Math.min(b.maxZ - margin, pos.z));
  }
}

// deps: { player, bones, dt, ix, iz, wantRun, inputMoving, camYaw, move, poolBounds, waterY, pool }
// move=false בזמן מעבר חלק (כניסה/יציאה) — רק תנוחת ציפה, בלי הזזה/קלט
export function updateSwim(loco, deps) {
  const { player, bones: B, dt, ix, iz, wantRun, inputMoving, camYaw, poolBounds, waterY, pool } = deps;
  const move = deps.move !== false;

  if (loco.swimPhase === undefined) { loco.swimPhase = 0; loco.swimBlend = 0; loco.rippleTimer = 0; }

  if (move) {
    const targetSpeed = inputMoving ? (wantRun ? SWIM_FAST_SPEED : SWIM_SPEED) : 0;
    const rate = targetSpeed > loco.speed ? SWIM_ACCEL : SWIM_DECEL;
    const dv = targetSpeed - loco.speed;
    const step = Math.sign(dv) * Math.min(Math.abs(dv), rate * dt);
    loco.speed += step;
    if (Math.abs(loco.speed) < 0.001) loco.speed = 0;

    let desiredYaw = player.yaw;
    if (inputMoving) desiredYaw = Math.atan2(ix, iz) + camYaw;
    const yawDiff = wrapAngle(desiredYaw - player.yaw);
    const turnStep = Math.max(-SWIM_TURN_RATE_MAX * dt, Math.min(SWIM_TURN_RATE_MAX * dt, yawDiff));
    if (inputMoving) player.yaw += turnStep;

    const prevX = player.pos.x, prevZ = player.pos.z;
    if (loco.speed > 0.01) {
      const dist = loco.speed * dt;
      const nx = player.pos.x + Math.sin(player.yaw) * dist;
      const nz = player.pos.z + Math.cos(player.yaw) * dist;
      const pos = { x: nx, z: nz };
      clampToSwimBounds(pos, poolBounds, SWIM_MARGIN);
      player.pos.x = pos.x; player.pos.z = pos.z;
    }
    player.speed = loco.speed;
    player.moving = loco.speed > 0.05;

    const instantActualSpeed = dt > 0 ? Math.hypot(player.pos.x - prevX, player.pos.z - prevZ) / dt : 0;
    loco.actualSpeed += (instantActualSpeed - loco.actualSpeed) * Math.min(1, dt * 8);
    if (loco.actualSpeed < 0.001) loco.actualSpeed = 0;
  }

  const movingNow = move && loco.actualSpeed > 0.05;
  const blendTarget = movingNow ? 1 : 0;
  const blendRate = 1 / SWIM_BLEND_T;
  loco.swimBlend += Math.max(-blendRate * dt, Math.min(blendRate * dt, blendTarget - loco.swimBlend));
  loco.swimBlend = clamp01(loco.swimBlend);

  // קידום פאזת החתירה: לפי מהירות בפועל בשחייה, קצב איטי קבוע כשצפים במקום
  if (movingNow) loco.swimPhase = frac1(loco.swimPhase + (loco.actualSpeed / STROKE_DIST) * dt);
  else loco.swimPhase = frac1(loco.swimPhase + IDLE_SWIM_RATE * dt);

  // אדוות סביב הגוף בזמן שחייה פעילה
  if (movingNow && pool && pool.spawnRipple) {
    loco.rippleTimer -= dt;
    if (loco.rippleTimer <= 0) {
      pool.spawnRipple({ x: player.pos.x, z: player.pos.z }, 0.7);
      loco.rippleTimer = 0.4;
    }
  }

  // ---------- תנוחת הגוף על פני המים: שכיבה אופקית אפיים (פרונה), ראש מורם קלות ----------
  // הערה כיול: אותו סימן (שלילי סביב ax.right) שמרים את בית-החזה מעל המים ממשיך
  // ומצטבר גם בצוואר — הרמת ראש עם סימן הפוך (חיובי) דווקא ביטלה את ההרמה שנבנתה
  // בעמוד השדרה. נמדד ואומת: ראש מעל פני המים אחרי התיקון (ר' תיעוד בדיקה).
  const ax = charAxes(player.yaw);
  rotW(B.Hips, ax.right, Math.PI / 2);
  B.Hips.position.y = (waterY ?? 0) - SWIM_HIP_SUBMERGE - player.pos.y;
  rotW(B.Spine, ax.right, -0.14);
  rotW(B.Spine1, ax.right, -0.16);
  rotW(B.Spine2, ax.right, -0.14);
  rotW(B.Neck, ax.right, -0.32); // מרימים את הראש מעל המים כדי לנשום/לראות קדימה

  const strokeAmt = 0.32 + loco.swimBlend * 0.68; // תנועה עדינה גם בציפה, מלאה בשחייה
  for (const side of ['Left', 'Right']) {
    const sign = side === 'Left' ? 1 : -1;
    const phase = frac1(loco.swimPhase + (side === 'Left' ? 0 : 0.5));
    const ang = phase * Math.PI * 2;
    // כתף: מעגל מלא (windmill) במישור הסגיטלי — קדימה-מעלה (התאוששות) → אחורה-מטה (משיכה)
    rotW(B[side + 'Arm'], ax.right, -Math.sin(ang) * 1.35 * strokeAmt - 0.15);
    rotW(B[side + 'Arm'], ax.fwd, Math.cos(ang) * 0.22 * sign * strokeAmt);
    // מרפק: כפוף גבוה בהתאוששות (מעל המים), ישר יותר במשיכה (מתחת למים)
    const above = Math.cos(ang) > 0;
    const elbowBend = (above ? ARM_RECOVERY_BEND : ARM_PULL_BEND) * strokeAmt;
    rotW(B[side + 'ForeArm'], ax.right, -elbowBend);
  }

  // רגליים: בעיטת פלטר קצבית, לסירוגין
  for (const side of ['Left', 'Right']) {
    const off = side === 'Left' ? 0 : 0.5;
    const kphase = frac1(loco.swimPhase * KICK_MULT + off);
    const kick = Math.sin(kphase * Math.PI * 2) * 0.4 * strokeAmt;
    rotW(B[side + 'UpLeg'], ax.right, -kick);
    B[side + 'Leg'].rotateX(Math.max(0, -kick) * 0.6);
  }

  loco.airborne = 0;
}
