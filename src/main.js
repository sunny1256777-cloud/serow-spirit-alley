import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

import {
  createWetCobbleAlleyMaps,
  createWeatheredTenjiMaps,
  createAgedTimberMaps,
  createKawaraMaps,
  createMachiaWindowMaps,
  createDelicateLeafSprigAtlas,
  createBarkMaps,
  createNaturalMossAtlas,
  createHairAndClothMaps,
  createSerowCoatMaps,
  createSoftGlowSprite
} from './textures.js';
import { buildAlleyEnvironment } from './alley.js';
import { buildCharacters } from './characters.js';
import { buildAtmosphere } from './atmosphere.js';

// Camera Presets tuned cleanly to @daybrams final shot (Serow centered mid-ground, stones below, girl + canopy above!)
const CAMERA_PRESETS = {
  hero: {
    pos: [-0.06, 0.78, 5.20],
    target: [0.06, 1.08, -1.6],
    fov: 40
  },
  macro: {
    pos: [0.38, 0.82, 1.62],
    target: [0.12, 0.78, 0.95],
    fov: 30
  },
  alley: {
    pos: [-0.22, 0.95, 2.95],
    target: [0.12, 1.05, -2.2],
    fov: 40
  },
  wide: {
    pos: [0.18, 1.35, 5.35],
    target: [0.02, 1.05, -2.4],
    fov: 48
  }
};

// Chiaroscuro Film Color Grading & Subtle RAW Micro-Grain ShaderPass
const CinemaGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uEnabled: { value: 1.0 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uEnabled;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 c = texel.rgb;

      if (uEnabled > 0.5) {
        // Filmic S-curve contrast without clipping highlights
        c = mix(c, smoothstep(0.015, 0.975, c), 0.38);

        // Rich split tone: deep cool moss-slate shadows + warm sunlit golden-green highs
        float lum = dot(c, vec3(0.299, 0.587, 0.114));
        vec3 shadowTint = vec3(0.92, 0.98, 0.96);
        vec3 highTint = vec3(1.04, 1.03, 0.93);
        c *= mix(shadowTint, highTint, smoothstep(0.18, 0.78, lum));

        // Natural soft optical lens vignette drawing eyes toward Serow & Girl
        vec2 d = vUv - 0.5;
        float vig = 1.0 - dot(d, d) * 0.42;
        c *= clamp(vig, 0.62, 1.0);

        // Ultra-fine camera grain (~1.1%) so 4K stills feel photographic rather than smooth CG
        float g = (rand(vUv * vec2(1920.0, 1080.0)) - 0.5) * 0.016;
        c += vec3(g);
      }

      gl_FragColor = vec4(clamp(c, 0.0, 1.0), texel.a);
    }
  `
};

function buildForestCanopyEnvMap(renderer) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, '#cfe5aa');
  g.addColorStop(0.28, '#466c36');
  g.addColorStop(0.55, '#19261d');
  g.addColorStop(0.76, '#101613');
  g.addColorStop(1.0, '#070a08');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  const patch = ctx.createRadialGradient(118, 22, 2, 118, 22, 32);
  patch.addColorStop(0, 'rgba(255,248,200,0.95)');
  patch.addColorStop(1, 'rgba(200,226,140,0)');
  ctx.fillStyle = patch;
  ctx.fillRect(68, 0, 100, 62);

  const equirect = new THREE.CanvasTexture(c);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromEquirectangular(equirect).texture;
  equirect.dispose();
  pmrem.dispose();
  return envTex;
}

const canvas = document.getElementById('scene-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.14;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c1610);
scene.fog = new THREE.FogExp2(0x16241b, 0.026);

const forestEnvMap = buildForestCanopyEnvMap(renderer);
scene.environment = forestEnvMap;
scene.environmentIntensity = 1.12;

const camera = new THREE.PerspectiveCamera(
  CAMERA_PRESETS.hero.fov,
  window.innerWidth / window.innerHeight,
  0.06,
  70
);
camera.position.set(...CAMERA_PRESETS.hero.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(...CAMERA_PRESETS.hero.target);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 0.55;
controls.maxDistance = 11.0;
controls.maxPolarAngle = Math.PI * 0.51;
controls.update();

// Balanced Daylight Forest Alley Rig (readable aged walls + luminous backlit sunbeam!)
const hemiLight = new THREE.HemisphereLight(0x97bfaa, 0x263227, 1.12);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff0bb, 3.85);
sunLight.position.set(-2.4, 9.4, -2.4);
sunLight.target.position.set(0.15, 0.4, 0.6);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 2.0;
sunLight.shadow.camera.far = 18.0;
sunLight.shadow.camera.left = -3.8;
sunLight.shadow.camera.right = 3.8;
sunLight.shadow.camera.top = 7.0;
sunLight.shadow.camera.bottom = -5.0;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.014;
scene.add(sunLight);
scene.add(sunLight.target);

// Directional Sky Bounce Fill (zero circular PointLight hotspot orbs on wet cobblestones!)
const bounceFill = new THREE.DirectionalLight(0xd9f0e2, 0.85);
bounceFill.position.set(1.6, 2.8, 4.2);
scene.add(bounceFill);

// Soft Ambient Cool Haze Fill far down alley
const backDepthLight = new THREE.DirectionalLight(0x9ed2aa, 0.55);
backDepthLight.position.set(0.0, 4.0, -9.0);
scene.add(backDepthLight);

const textures = {
  cobble: createWetCobbleAlleyMaps(),
  tenji: createWeatheredTenjiMaps(),
  timber: createAgedTimberMaps(),
  kawara: createKawaraMaps(),
  window: createMachiaWindowMaps(),
  leafAtlas: createDelicateLeafSprigAtlas(),
  bark: createBarkMaps(),
  mossAtlas: createNaturalMossAtlas(),
  hair: createHairAndClothMaps(),
  serowCoat: createSerowCoatMaps(),
  glowSprite: createSoftGlowSprite()
};

const alley = buildAlleyEnvironment(textures);
const characters = buildCharacters(textures);
const atmosphere = buildAtmosphere(textures);

scene.add(alley.group);
scene.add(characters.group);
scene.add(atmosphere.group);

const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.34,
  0.40,
  1.15
);
const outputPass = new OutputPass();
const gradePass = new ShaderPass(CinemaGradeShader);

composer.addPass(renderPass);
composer.addPass(bloomPass);
composer.addPass(outputPass);
composer.addPass(gradePass);

// =========================================================================
// VIEWPORT CLAY VS. FINAL RENDER TOGGLE
// =========================================================================
let isClayMode = false;
const originalMaterials = new Map();
const claySolidMat = new THREE.MeshStandardMaterial({
  color: 0x9ea3a9,
  roughness: 0.78,
  metalness: 0.04
});
const clayCutoutCache = new Map();

function getClayMaterialForMesh(origMat) {
  if (origMat && origMat.alphaTest > 0 && origMat.map) {
    if (!clayCutoutCache.has(origMat.uuid)) {
      const m = new THREE.MeshStandardMaterial({
        color: 0x9aa0a6,
        alphaMap: origMat.map,
        map: origMat.map,
        alphaTest: origMat.alphaTest,
        side: THREE.DoubleSide,
        roughness: 0.85
      });
      m.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          diffuseColor.rgb = vec3(0.62, 0.64, 0.67);
          `
        );
      };
      clayCutoutCache.set(origMat.uuid, m);
    }
    return clayCutoutCache.get(origMat.uuid);
  }
  return claySolidMat;
}

function setClayMode(enabled) {
  isClayMode = enabled;
  characters.setClayMode(enabled);
  atmosphere.setClayMode(enabled);
  alley.setClayMode(enabled);
  gradePass.uniforms.uEnabled.value = enabled ? 0.0 : 1.0;

  if (enabled) {
    scene.background.setHex(0x3a3e42);
    scene.fog.density = 0.0;
    scene.environmentIntensity = 0.35;
    sunLight.intensity = 1.65;
    hemiLight.intensity = 1.15;
    bloomPass.strength = 0.0;

    scene.traverse((obj) => {
      if ((obj.isMesh || obj.isInstancedMesh) && !obj.userData.isFurShell) {
        if (!originalMaterials.has(obj.uuid)) {
          originalMaterials.set(obj.uuid, obj.material);
        }
        obj.material = getClayMaterialForMesh(originalMaterials.get(obj.uuid));
      }
    });
  } else {
    scene.background.setHex(0x0c1610);
    scene.fog.density = 0.026;
    scene.environmentIntensity = 1.12;
    sunLight.intensity = 3.85;
    hemiLight.intensity = 1.12;
    bloomPass.strength = 0.34;

    scene.traverse((obj) => {
      if ((obj.isMesh || obj.isInstancedMesh) && originalMaterials.has(obj.uuid)) {
        obj.material = originalMaterials.get(obj.uuid);
      }
    });
  }

  document.getElementById('btn-mode-clay').classList.toggle('active', enabled);
  document.getElementById('btn-mode-render').classList.toggle('active', !enabled);
}

// =========================================================================
// CAMERA PRESETS & DETERMINISTIC 4K CAPTURE
// =========================================================================
let camTransition = null;

function applyPreset(name, instant = false) {
  const p = CAMERA_PRESETS[name];
  if (!p) return;

  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === name);
  });

  if (instant) {
    camTransition = null;
    camera.fov = p.fov;
    camera.position.set(...p.pos);
    controls.target.set(...p.target);
    camera.updateProjectionMatrix();
    controls.update();
    return;
  }

  camTransition = {
    startPos: camera.position.clone(),
    startTarget: controls.target.clone(),
    startFov: camera.fov,
    endPos: new THREE.Vector3(...p.pos),
    endTarget: new THREE.Vector3(...p.target),
    endFov: p.fov,
    t: 0
  };
}

function renderAtResolution(width, height, presetName = null, clay = isClayMode) {
  if (presetName) applyPreset(presetName, true);
  if (clay !== isClayMode) setClayMode(clay);

  const prevW = window.innerWidth;
  const prevH = window.innerHeight;
  const prevDpr = renderer.getPixelRatio();
  const prevAspect = camera.aspect;

  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  composer.setPixelRatio(1);
  composer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  characters.update(0.8);
  atmosphere.update(0.8);
  composer.render();

  const dataUrl = canvas.toDataURL('image/png');

  camera.aspect = prevAspect;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(prevDpr);
  renderer.setSize(prevW, prevH, true);
  composer.setPixelRatio(prevDpr);
  composer.setSize(prevW, prevH);
  composer.render();

  return dataUrl;
}

window.render4KPng = renderAtResolution;
window.applyPreset = applyPreset;
window.setClayMode = setClayMode;

const toastEl = document.getElementById('toast');
function showToast(msg, ms = 2200) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toastEl.classList.add('hidden'), ms);
}

document.getElementById('btn-mode-clay').addEventListener('click', () => setClayMode(true));
document.getElementById('btn-mode-render').addEventListener('click', () => setClayMode(false));

document.querySelectorAll('.preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => applyPreset(btn.dataset.preset, false));
});

const guideEl = document.getElementById('portrait-guide');
document.getElementById('btn-guide').addEventListener('click', (e) => {
  guideEl.classList.toggle('hidden');
  e.currentTarget.classList.toggle('active', !guideEl.classList.contains('hidden'));
});

document.getElementById('btn-capture-4k').addEventListener('click', () => {
  showToast('Rendering 2160x3840 4K PNG...', 3500);
  requestAnimationFrame(() => {
    const isPortraitGuide = !guideEl.classList.contains('hidden') || window.innerHeight >= window.innerWidth;
    const w = isPortraitGuide ? 2160 : 3840;
    const h = isPortraitGuide ? 3840 : 2160;
    const url = renderAtResolution(w, h);
    const link = document.createElement('a');
    link.download = `serow-spirit-${w}x${h}.png`;
    link.href = url;
    link.click();
    showToast(`Saved ${w}x${h} 4K PNG!`, 2500);
  });
});

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  composer.setPixelRatio(dpr);
  composer.setSize(w, h);
});

const clock = new THREE.Clock();
let frameCount = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  if (camTransition) {
    camTransition.t = Math.min(1, camTransition.t + dt * 1.9);
    const k = 1 - Math.pow(1 - camTransition.t, 3);
    camera.position.lerpVectors(camTransition.startPos, camTransition.endPos, k);
    controls.target.lerpVectors(camTransition.startTarget, camTransition.endTarget, k);
    camera.fov = THREE.MathUtils.lerp(camTransition.startFov, camTransition.endFov, k);
    camera.updateProjectionMatrix();
    if (camTransition.t >= 1) camTransition = null;
  }

  controls.update();
  characters.update(elapsed);
  atmosphere.update(elapsed);
  if (frameCount % 2 === 0 && !isClayMode) {
    alley.update(elapsed);
  }
  frameCount++;

  composer.render();
}

animate();
