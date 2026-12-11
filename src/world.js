// ===== מתאם העולם: מחבר את הבית (house.js), החוץ (outdoor.js) והבריכה (pool.js) =====
import { state } from './state.js';
import { buildHouse } from './house.js';
import { buildOutdoor } from './outdoor.js';
import { buildPool, computePoolFootprint } from './pool.js';

export function buildWorld(scene) {
  const tier = state.houseTier;
  const house = buildHouse(scene, tier);

  // מחשבים את מלבן החסימה של הבריכה *לפני* בניית היער, כדי שעצים/סלעים/פרחים/חיות
  // לא יצמחו בתוך שטח הבריכה והדק שלה (pool.js נבנה בפועל אחרי, אבל המידות זהות —
  // computePoolFootprint היא פונקציה טהורה בלי תלות בסדר)
  const poolFootprint = computePoolFootprint(house.houseRect, tier);
  const outdoor = buildOutdoor(scene, house.houseRect, tier,
    poolFootprint && poolFootprint.avoidRect, poolFootprint && poolFootprint.groundHoleRect);
  const pool = buildPool(scene, house.houseRect, tier);

  // מחברים את רפרנסי הבית (חלונות/מנורת כניסה) למערכת יום-הלילה של outdoor
  outdoor.windowMat = house.windowMat;
  outdoor.entranceLight = house.entranceLight;
  outdoor.entranceBulbMat = house.entranceBulbMat;

  const colliders = [...house.colliders, ...outdoor.colliders, ...(pool ? pool.colliders : [])];
  const interactables = [...house.interactables, ...(pool ? pool.interactables : [])];

  return {
    colliders,
    interactables,
    bounds: outdoor.bounds,
    spawn: house.spawn,
    tier,
    roomSize: house.roomSize,
    houseRect: house.houseRect,
    wallMeshes: house.wallMeshes,
    house,
    outdoor,
    pool,
  };
}

// נקרא כל פריים מ-main.js: מקדם את דלת הבית (פתיחה/סגירה אוטומטית), את
// מערכת העולם החיצוני (יום-לילה, חיות, צ'קפוינטים) ואת הבריכה (גלים/אדוות/תאורה)
export function updateOutdoor(world, dt, playerPos) {
  if (world.house.door) world.house.door.update(dt, playerPos);
  if (world.outdoor) world.outdoor.update(dt, playerPos);
  if (world.pool) world.pool.update(dt, playerPos, world.outdoor ? (world.outdoor.isNightK || 0) : 0);
}
