// ===== טעינת נכסים: טקסטורות PBR, HDRI, מודל הדמות =====
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const texLoader = new THREE.TextureLoader();
const texCache = new Map();

// טוען סט PBR (צבע/נורמל/חספוס) ומחזיר MeshStandardMaterial
export function pbrMaterial(slug, { repeat = [1, 1], color = 0xffffff, roughness = 1, metalness = 0 } = {}) {
  const maps = loadTexSet(slug, repeat);
  return new THREE.MeshStandardMaterial({
    map: maps.diff, normalMap: maps.nor, roughnessMap: maps.rough,
    color, roughness, metalness,
  });
}

export function loadTexSet(slug, repeat = [1, 1]) {
  const key = `${slug}|${repeat[0]}x${repeat[1]}`;
  if (texCache.has(key)) return texCache.get(key);
  const base = `./assets/textures/${slug}`;
  const mk = (file, srgb) => {
    const t = texLoader.load(`${base}/${file}`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const set = { diff: mk('diff.jpg', true), nor: mk('nor.jpg', false), rough: mk('rough.jpg', false) };
  texCache.set(key, set);
  return set;
}

export function loadHDRI(renderer, scene) {
  return new Promise((resolve) => {
    new RGBELoader().load('./assets/hdri/studio.hdr', (tex) => {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const env = pmrem.fromEquirectangular(tex).texture;
      scene.environment = env;
      scene.environmentIntensity = 0.35;
      tex.dispose(); pmrem.dispose();
      resolve(env);
    });
  });
}

function loadGLB(url) {
  return new Promise((resolve, reject) => {
    new GLTFLoader().load(url, resolve, undefined, reject);
  });
}

// הדמות: מודל אנושי (Ready Player Me) + אנימציות מדמות החייל (שלד תואם Mixamo)
export async function loadCharacter(avatarId = 4) {
  const [human, soldier] = await Promise.all([
    loadGLB(`./assets/models/candidates/av${avatarId}.glb`),
    loadGLB('./assets/models/character.glb'),
  ]);
  return { human, soldier };
}
