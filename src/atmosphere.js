import * as THREE from 'three';

function createRayMaterial(intensity = 0.055, colorHex = 0xebf2a2) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        float fresnel = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float edgeFade = pow(fresnel, 3.0);

        float topFade = smoothstep(0.98, 0.68, vUv.y);
        float botFade = smoothstep(0.06, 0.42, vUv.y);

        float s1 = 0.5 + 0.5 * sin(vUv.x * 31.4159 + uTime * 0.22);
        float s2 = 0.5 + 0.5 * sin(vUv.x * 56.5486 - uTime * 0.16 + 1.1);
        float streaks = pow(mix(s1 * s2, 1.0, 0.22), 1.3);

        float alpha = edgeFade * topFade * botFade * streaks * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

/**
 * Multi-octave curled wispy spirit mist tendril inspired by Embergen simulation (step_15_shot_2).
 */
function createSpiritWispMaterial(colorHex = 0xd6e6e4, opacity = 0.28) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity }
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float wave = sin(uv.x * 5.2 - uTime * 0.6) * 0.045 * sin(uv.x * 3.14159);
        p.y += wave;
        p.z += cos(uv.x * 4.1 + uTime * 0.45) * 0.03;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p *= 2.07;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 q = vec2(fbm(vUv * 3.2 - vec2(uTime * 0.08, 0.0)), fbm(vUv * 3.2 + vec2(4.2, uTime * 0.05)));
        float n = fbm(vUv * 4.5 + q * 1.4 - vec2(uTime * 0.11, 0.0));
        float envX = sin(vUv.x * 3.14159265);
        float envY = sin(vUv.y * 3.14159265);
        float smoke = smoothstep(0.38, 0.90, n) * pow(envX, 0.9) * pow(envY, 1.4);
        gl_FragColor = vec4(uColor, smoke * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide
  });
}

export function buildAtmosphere(tex) {
  const group = new THREE.Group();
  group.name = 'Atmosphere';

  // Crisp subtle diagonal dappled sunlight beams
  const rayMaterials = [];
  const beamConfigs = [
    { pos: [-0.08, 2.55, 0.05], rot: [0.14, 0.0, -0.24], rTop: 0.18, rBot: 0.58, len: 5.2, intensity: 0.058, color: 0xedf6a6 },
    { pos: [0.16, 2.75, -0.75], rot: [0.15, 0.0, -0.26], rTop: 0.14, rBot: 0.45, len: 5.0, intensity: 0.052, color: 0xdff096 },
    { pos: [-0.28, 2.85, -2.1], rot: [0.14, 0.0, -0.25], rTop: 0.16, rBot: 0.52, len: 5.2, intensity: 0.045, color: 0xd2e892 }
  ];

  for (const cfg of beamConfigs) {
    const geo = new THREE.CylinderGeometry(cfg.rTop, cfg.rBot, cfg.len, 24, 1, true);
    const mat = createRayMaterial(cfg.intensity, cfg.color);
    rayMaterials.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...cfg.pos);
    mesh.rotation.set(...cfg.rot);
    mesh.renderOrder = 6;
    group.add(mesh);
  }

  // Subtle floating dust motes strictly inside lit central beam zone
  const moteCount = 110;
  const motePositions = new Float32Array(moteCount * 3);
  const motePhases = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3 + 0] = (Math.random() - 0.5) * 2.2;
    motePositions[i * 3 + 1] = 0.20 + Math.random() * 2.8;
    motePositions[i * 3 + 2] = 2.8 - Math.random() * 8.5;
    motePhases[i] = Math.random() * Math.PI * 2;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    map: tex.glowSprite,
    color: 0xf4fcc6,
    size: 0.026,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.renderOrder = 7;
  group.add(motes);

  // Embergen-style curling ghostly wisps in lower-left & lower-right foreground (step_15_shot_5)
  const wispMaterials = [];
  const wispSpecs = [
    { pos: [-0.42, 0.24, 2.35], rot: [0.06, 0.36, 0.28], w: 0.88, h: 0.36, op: 0.34 },
    { pos: [0.46, 0.22, 2.25], rot: [-0.04, -0.40, -0.22], w: 0.85, h: 0.32, op: 0.30 },
    { pos: [-0.28, 0.12, 1.80], rot: [-0.42, 0.24, 0.16], w: 0.68, h: 0.25, op: 0.22 },
    { pos: [0.35, 0.14, 1.75], rot: [-0.42, -0.25, -0.14], w: 0.68, h: 0.24, op: 0.20 }
  ];
  for (const w of wispSpecs) {
    const mat = createSpiritWispMaterial(0xdbe8e6, w.op);
    wispMaterials.push(mat);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w.w, w.h, 20, 8), mat);
    mesh.position.set(...w.pos);
    mesh.rotation.set(...w.rot);
    mesh.renderOrder = 8;
    group.add(mesh);
  }

  return {
    group,
    setClayMode(enabled) {
      group.visible = !enabled;
    },
    update(time) {
      for (const m of rayMaterials) m.uniforms.uTime.value = time;
      for (const w of wispMaterials) w.uniforms.uTime.value = time;
      const posAttr = moteGeo.attributes.position;
      for (let i = 0; i < moteCount; i++) {
        const ph = motePhases[i];
        const y = posAttr.getY(i) + Math.sin(time * 0.65 + ph) * 0.0006;
        const x = posAttr.getX(i) + Math.cos(time * 0.48 + ph) * 0.00035;
        posAttr.setXY(i, x, y);
      }
      posAttr.needsUpdate = true;
    }
  };
}
