import * as THREE from 'three';

function createOrganicLoft(points, rxFn, ryFn, tubularSegs = 28, radialSegs = 22, taperEnds = true) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(tubularSegs, false);

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const P = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    let rx = rxFn(t);
    let ry = ryFn(t);
    if (taperEnds) {
      if (i === 0) {
        rx *= 0.16;
        ry *= 0.16;
      } else if (i === tubularSegs) {
        rx *= 0.14;
        ry *= 0.14;
      }
    }

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);

      positions.push(
        P.x + (cos * N.x * rx + sin * B.x * ry),
        P.y + (cos * N.y * rx + sin * B.y * ry),
        P.z + (cos * N.z * rx + sin * B.z * ry)
      );
      uvs.push(u, t);
    }
  }

  const rowStride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * rowStride + j;
      const b = (i + 1) * rowStride + j;
      const c = (i + 1) * rowStride + (j + 1);
      const d = i * rowStride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Edge-Feathered Silky Halo Fur Fringe (only rims & profile fuzzy hairs -> ZERO interior sheep spots!).
 */
function createFineVelvetFurShell(layerNorm, shellOffset) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uLayer: { value: layerNorm },
      uOffset: { value: shellOffset },
      uSunDir: { value: new THREE.Vector3(-0.24, 0.86, -0.45).normalize() },
      uBaseColor: { value: new THREE.Color(0xf2ead9) },
      uShadowColor: { value: new THREE.Color(0x9a9484) },
      uSunTint: { value: new THREE.Color(0xffeeb8) },
      uTime: { value: 0.0 }
    },
    vertexShader: `
      uniform float uOffset;
      uniform float uLayer;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      void main() {
        vLocalPos = position;
        float droop = uLayer * 0.004;
        vec3 displaced = position + normal * uOffset + vec3(0.0, -droop, -droop * 0.3);
        vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uLayer;
      uniform vec3 uSunDir;
      uniform vec3 uBaseColor;
      uniform vec3 uShadowColor;
      uniform vec3 uSunTint;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      float hash31(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.23));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(
            mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
            mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x),
            f.y
          ),
          mix(
            mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
            mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x),
            f.y
          ),
          f.z
        );
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Only fuzz silhouettes & grazing angles cleanly -> center coat stays sleek photographic fur!
        float fresnel = 1.0 - clamp(abs(dot(N, V)), 0.0, 1.0);
        float rimMask = smoothstep(0.28, 0.85, fresnel);
        if (rimMask < 0.02) discard;

        float n = noise(vLocalPos * vec3(240.0, 560.0, 240.0));
        float hairAlpha = smoothstep(mix(0.25, 0.65, uLayer), mix(0.55, 0.90, uLayer), n);
        float alpha = hairAlpha * rimMask * (1.0 - uLayer * 0.45) * 0.68;
        if (alpha < 0.03) discard;

        float NdotL = clamp(dot(N, uSunDir) * 0.55 + 0.45, 0.0, 1.0);
        vec3 col = mix(uShadowColor, uBaseColor, smoothstep(0.12, 0.86, NdotL));
        col += uSunTint * pow(fresnel, 1.6) * (0.45 + 0.35 * uLayer);

        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide
  });
}

function attachFineFur(parent, geo, mats, pos = [0, 0, 0], rot = [0, 0, 0]) {
  for (let i = 0; i < mats.length; i++) {
    const m = new THREE.Mesh(geo, mats[i]);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.userData.isFurShell = true;
    parent.add(m);
  }
}

/**
 * Photorealistic Sleek 3/4 Hero Serow (with visible 4 Eyes!) + Graceful Back-View Sailor Schoolgirl.
 */
export function buildCharacters(tex) {
  const root = new THREE.Group();
  root.name = 'Characters';

  const SHELL_COUNT = 5;
  const furMats = [];
  for (let i = 0; i < SHELL_COUNT; i++) {
    const t = (i + 1) / SHELL_COUNT;
    furMats.push(createFineVelvetFurShell(t, 0.0014 * (i + 1)));
  }

  // =========================================================================
  // 1. REALISTIC ATHLETIC SEROW SPIRIT (Smooth Sculpt + Combed Coat Texture)
  // =========================================================================
  const serow = new THREE.Group();
  serow.name = 'SerowSpirit';

  // High-res realistic hair coat texture with velvet rim backlight glow built into PBR shader
  const coatMat = new THREE.MeshStandardMaterial({
    map: tex.serowCoat.map,
    bumpMap: tex.serowCoat.bumpMap,
    bumpScale: 0.012,
    color: 0xe2dbcc,
    roughness: 0.86,
    metalness: 0.02
  });
  coatMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      float rimFres = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 2.6);
      totalEmissiveRadiance += vec3(0.42, 0.39, 0.25) * rimFres;
      `
    );
  };

  const darkShinMat = new THREE.MeshStandardMaterial({
    map: tex.serowCoat.map,
    bumpMap: tex.serowCoat.bumpMap,
    bumpScale: 0.008,
    color: 0x1c1d1c,
    roughness: 0.72,
    metalness: 0.06
  });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0x171615, roughness: 0.42, metalness: 0.16 });
  const earInnerMat = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.9 });
  const eyeSocketMat = new THREE.MeshStandardMaterial({ color: 0x100e0d, roughness: 0.65 });
  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 3.6,
    roughness: 0.04
  });

  // 1a. Graceful Sculpted Antelope-Goat Body
  const torsoGeo = createOrganicLoft(
    [
      [0, 0.63, -0.46],
      [0, 0.67, -0.25],
      [0, 0.64, -0.01],
      [0, 0.68, 0.21],
      [0, 0.76, 0.32]
    ],
    (t) => {
      if (t < 0.22) return 0.105 + t * 0.28;
      if (t < 0.56) return 0.16 - Math.sin((t - 0.22) * 3.0) * 0.014;
      if (t < 0.86) return 0.152;
      return 0.132 - (t - 0.86) * 0.22;
    },
    (t) => {
      if (t < 0.22) return 0.125 + t * 0.32;
      if (t < 0.58) return 0.188 - Math.sin((t - 0.22) * 3.2) * 0.016;
      if (t < 0.86) return 0.195;
      return 0.160 - (t - 0.86) * 0.24;
    },
    32,
    24
  );
  const torsoMesh = new THREE.Mesh(torsoGeo, coatMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  serow.add(torsoMesh);
  attachFineFur(serow, torsoGeo, furMats);

  // Shaggy Throat & Brisket Crest
  const maneGeo = createOrganicLoft(
    [[0, 0.54, 0.22], [0, 0.68, 0.31], [0, 0.83, 0.33], [0, 0.94, 0.31]],
    (t) => Math.sin(Math.pow(t, 0.7) * Math.PI) * 0.088 + 0.05,
    (t) => Math.sin(Math.pow(t, 0.7) * Math.PI) * 0.105 + 0.055,
    18,
    18
  );
  const maneMesh = new THREE.Mesh(maneGeo, coatMat);
  maneMesh.castShadow = true;
  maneMesh.receiveShadow = true;
  serow.add(maneMesh);
  attachFineFur(serow, maneGeo, furMats);

  // Short Bob-Tail
  const tailGeo = createOrganicLoft(
    [[0, 0.67, -0.45], [0, 0.63, -0.53], [0, 0.57, -0.54]],
    (t) => 0.036 * (1 - t * 0.55),
    (t) => 0.042 * (1 - t * 0.55),
    10,
    10
  );
  const tailMesh = new THREE.Mesh(tailGeo, coatMat);
  tailMesh.castShadow = true;
  serow.add(tailMesh);
  attachFineFur(serow, tailGeo, furMats);

  // 1b. Articulated Neck & Turned Head (Eyes Clearly Exposed on Cheek/Brow Planes!)
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.74, 0.29);
  neckPivot.rotation.set(0.06, -0.78, 0.03);

  const neckGeo = createOrganicLoft(
    [[0, -0.02, -0.02], [0, 0.10, 0.04], [0, 0.22, 0.075]],
    (t) => 0.092 * (1 - t * 0.26),
    (t) => 0.112 * (1 - t * 0.24),
    14,
    16
  );
  const neckMesh = new THREE.Mesh(neckGeo, coatMat);
  neckMesh.castShadow = true;
  neckPivot.add(neckMesh);
  attachFineFur(neckPivot, neckGeo, furMats);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.21, 0.07);
  headGroup.rotation.set(-0.06, -0.14, -0.03);

  const skullGeo = createOrganicLoft(
    [[0, 0.015, -0.055], [0, 0.028, 0.02], [0, 0.005, 0.105], [0, -0.028, 0.185]],
    (t) => {
      if (t < 0.30) return 0.074 + Math.sin(t * Math.PI) * 0.016;
      return 0.080 * (1 - (t - 0.30) * 0.72);
    },
    (t) => {
      if (t < 0.30) return 0.088 + Math.sin(t * Math.PI) * 0.018;
      return 0.094 * (1 - (t - 0.30) * 0.68);
    },
    24,
    20
  );

  // Subtle Vertex Pigmentation (creamy coat + tawny peach muzzle + shadowed brow eye sockets!)
  const skPos = skullGeo.attributes.position;
  const skCols = [];
  for (let i = 0; i < skPos.count; i++) {
    const z = skPos.getZ(i);
    const x = skPos.getX(i);
    const y = skPos.getY(i);
    const muz = THREE.MathUtils.clamp((z - 0.075) / 0.105, 0, 1);
    let r = THREE.MathUtils.lerp(0.92, 0.78, muz);
    let g = THREE.MathUtils.lerp(0.90, 0.60, muz);
    let b = THREE.MathUtils.lerp(0.84, 0.46, muz);
    if (z > 0.02 && z < 0.115 && Math.abs(x) > 0.034 && y > -0.012) {
      r *= 0.48;
      g *= 0.44;
      b *= 0.41;
    }
    skCols.push(r, g, b);
  }
  skullGeo.setAttribute('color', new THREE.Float32BufferAttribute(skCols, 3));

  const skullMat = new THREE.MeshStandardMaterial({
    map: tex.serowCoat.map,
    bumpMap: tex.serowCoat.bumpMap,
    bumpScale: 0.009,
    vertexColors: true,
    roughness: 0.85
  });
  const skullMesh = new THREE.Mesh(skullGeo, skullMat);
  skullMesh.castShadow = true;
  skullMesh.receiveShadow = true;
  headGroup.add(skullMesh);
  attachFineFur(headGroup, skullGeo, furMats);

  // Delicate Wet Dark Rhinarium Nose & Muzzle Cleft
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), darkShinMat);
  nose.scale.set(1.15, 0.65, 0.88);
  nose.position.set(0, -0.025, 0.188);
  headGroup.add(nose);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.004, 0.014), darkShinMat);
  mouth.position.set(0, -0.041, 0.174);
  headGroup.add(mouth);

  // Natural Pointed Furry Serow Ears
  for (const s of [-1, 1]) {
    const earG = new THREE.Group();
    earG.position.set(s * 0.060, 0.078, -0.015);
    earG.rotation.set(0.22, s * 0.28, -s * 0.86);

    const earGeo = createOrganicLoft(
      [[0, 0, 0], [0, 0.090, 0.0], [0, 0.18, 0.006]],
      (t) => Math.sin(Math.pow(t, 0.5) * Math.PI) * 0.045 + 0.007,
      (t) => (Math.sin(Math.pow(t, 0.5) * Math.PI) * 0.045 + 0.007) * 0.28,
      12,
      12
    );
    const earOuter = new THREE.Mesh(earGeo, coatMat);
    earOuter.castShadow = true;
    earG.add(earOuter);
    attachFineFur(earG, earGeo, furMats, [0, 0, -0.003]);

    const earInner = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.125, 10), earInnerMat);
    earInner.scale.set(0.88, 1.0, 0.15);
    earInner.position.set(0, 0.088, 0.018);
    earG.add(earInner);
    headGroup.add(earG);
  }

  // Curved Ringed Horns
  for (const s of [-1, 1]) {
    const hornGeo = createOrganicLoft(
      [[s * 0.030, 0.088, -0.008], [s * 0.044, 0.162, -0.034], [s * 0.054, 0.218, -0.070]],
      (t) => 0.015 * (1 - t * 0.72),
      (t) => 0.016 * (1 - t * 0.72),
      10,
      10
    );
    const horn = new THREE.Mesh(hornGeo, hornMat);
    horn.castShadow = true;
    headGroup.add(horn);
  }

  // FOUR PIERCING ALMOND-SLIT WHITE SPIRIT EYES (Mounted clearly outside skull orbital plane!)
  function addPiercingEye(x, y, z, rx, ry, rz, sx, sy, sz) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(rx, ry, rz);

    const crease = new THREE.Mesh(new THREE.SphereGeometry(0.015, 12, 10), eyeSocketMat);
    crease.scale.set(sx * 1.32, sy * 1.30, sz * 0.8);
    g.add(crease);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.013, 14, 12), eyeGlowMat);
    iris.scale.set(sx, sy, sz);
    iris.position.z = 0.007;
    g.add(iris);
    return g;
  }

  for (const s of [-1, 1]) {
    headGroup.add(addPiercingEye(s * 0.062, 0.014, 0.092, 0.04, s * 0.45, -s * 0.18, 0.68, 0.92, 0.55));
    headGroup.add(addPiercingEye(s * 0.068, 0.046, 0.076, -0.04, s * 0.48, -s * 0.14, 0.50, 0.66, 0.50));
  }

  neckPivot.add(headGroup);
  serow.add(neckPivot);

  // 1c. Four Athletic Stepped Legs
  const legSpecs = [
    { hip: [0.066, 0.61, 0.21], mid: [0.078, 0.40, 0.25], knee: [0.082, 0.25, 0.26], ankle: [0.078, 0.07, 0.28], hoof: [0.078, 0.015, 0.295] },
    { hip: [-0.066, 0.61, 0.19], mid: [-0.076, 0.40, 0.15], knee: [-0.078, 0.25, 0.12], ankle: [-0.076, 0.07, 0.10], hoof: [-0.076, 0.015, 0.115] },
    { hip: [0.070, 0.63, -0.31], mid: [0.084, 0.42, -0.25], knee: [0.084, 0.27, -0.29], ankle: [0.080, 0.08, -0.21], hoof: [0.080, 0.015, -0.19] },
    { hip: [-0.070, 0.63, -0.34], mid: [-0.084, 0.43, -0.40], knee: [-0.086, 0.28, -0.44], ankle: [-0.082, 0.08, -0.40], hoof: [-0.082, 0.015, -0.38] }
  ];

  for (const leg of legSpecs) {
    const upperGeo = createOrganicLoft(
      [leg.hip, leg.mid, leg.knee],
      (t) => (t < 0.2 ? 0.062 : t < 0.72 ? 0.062 * (1 - (t - 0.2) * 0.62) : 0.038 * (1 - (t - 0.72) * 3.0)),
      (t) => (t < 0.2 ? 0.076 : t < 0.72 ? 0.076 * (1 - (t - 0.2) * 0.62) : 0.046 * (1 - (t - 0.72) * 3.0)),
      16,
      14,
      false
    );
    const upperMesh = new THREE.Mesh(upperGeo, coatMat);
    upperMesh.castShadow = true;
    serow.add(upperMesh);
    attachFineFur(serow, upperGeo, furMats);

    const lowerGeo = createOrganicLoft(
      [leg.mid, leg.knee, leg.ankle, leg.hoof],
      (t) => 0.028 * (1 - t * 0.34),
      (t) => 0.031 * (1 - t * 0.34),
      16,
      12,
      false
    );
    const lowerMesh = new THREE.Mesh(lowerGeo, darkShinMat);
    lowerMesh.castShadow = true;
    serow.add(lowerMesh);

    for (const toe of [-0.008, 0.008]) {
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.013, 0.03, 10), hornMat);
      hoof.position.set(leg.hoof[0] + toe, 0.015, leg.hoof[2] + 0.008);
      hoof.castShadow = true;
      serow.add(hoof);
    }
  }

  // Scaled & positioned cleanly in central sunlit alley so bottom flagstones & side houses shine!
  serow.scale.setScalar(0.86);
  serow.position.set(0.06, 0.0, 0.72);
  serow.rotation.y = 0.96;
  root.add(serow);

  // =========================================================================
  // 2. GRACEFUL SCHOOLGIRL WALKING DOWN SUNLIT ALLEY (Matches step_15_shot_4!)
  // =========================================================================
  const girl = new THREE.Group();
  girl.name = 'Schoolgirl';

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2c4b2, roughness: 0.70 });
  const blouseMat = new THREE.MeshStandardMaterial({
    bumpMap: tex.hair.bumpMap,
    bumpScale: 0.006,
    color: 0xeef0eb,
    roughness: 0.78
  });
  const navyMat = new THREE.MeshStandardMaterial({
    color: 0x16223a,
    roughness: 0.74,
    side: THREE.DoubleSide
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xf2f4f6,
    roughness: 0.62,
    side: THREE.DoubleSide
  });
  const hairMat = new THREE.MeshStandardMaterial({
    map: tex.hair.map,
    bumpMap: tex.hair.bumpMap,
    bumpScale: 0.025,
    color: 0x3b2b23,
    roughness: 0.78, // matte silky natural hair instead of glossy bowling-ball shine!
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  hairMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      float hRim = pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0), 2.8);
      totalEmissiveRadiance += vec3(0.38, 0.34, 0.18) * hRim;
      `
    );
  };
  const sockMat = new THREE.MeshStandardMaterial({ color: 0xe6e8e4, roughness: 0.82 });
  const loaferMat = new THREE.MeshStandardMaterial({ color: 0x1f1612, roughness: 0.48 });

  // 2a. Slim Natural Legs, Socks & Loafers
  for (const gl of [{ side: -1, zOff: -0.025 }, { side: 1, zOff: 0.035 }]) {
    const legGeo = createOrganicLoft(
      [[gl.side * 0.060, 0.70, 0], [gl.side * 0.056, 0.44, gl.zOff * 0.5], [gl.side * 0.054, 0.22, gl.zOff]],
      (t) => 0.036 * (1 - t * 0.24),
      (t) => 0.038 * (1 - t * 0.24),
      12,
      12,
      false
    );
    const lMesh = new THREE.Mesh(legGeo, skinMat);
    lMesh.castShadow = true;
    girl.add(lMesh);

    const sockGeo = createOrganicLoft(
      [[gl.side * 0.054, 0.23, gl.zOff], [gl.side * 0.053, 0.12, gl.zOff], [gl.side * 0.053, 0.025, gl.zOff]],
      (t) => 0.030 * (1 - t * 0.12),
      (t) => 0.030 * (1 - t * 0.12),
      8,
      10,
      false
    );
    const sock = new THREE.Mesh(sockGeo, sockMat);
    sock.castShadow = true;
    girl.add(sock);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.038, 0.132), loaferMat);
    shoe.position.set(gl.side * 0.053, 0.019, gl.zOff + 0.025);
    shoe.castShadow = true;
    girl.add(shoe);
  }

  // 2b. Box-Pleated Navy Skirt
  const skirtSegs = 72;
  const skirtRings = 12;
  const skirtPositions = [];
  const skirtIndices = [];
  for (let r = 0; r <= skirtRings; r++) {
    const t = r / skirtRings;
    const y = THREE.MathUtils.lerp(0.92, 0.49, t);
    const baseRad = THREE.MathUtils.lerp(0.105, 0.224, t);
    const pleatAmp = THREE.MathUtils.lerp(0.004, 0.022, t);
    for (let c = 0; c <= skirtSegs; c++) {
      const a = (c / skirtSegs) * Math.PI * 2;
      const pleat = Math.sin(a * 16.0) * pleatAmp;
      const rad = baseRad + pleat;
      skirtPositions.push(Math.cos(a) * rad * 1.05, y, Math.sin(a) * rad * 0.92);
    }
  }
  const sStride = skirtSegs + 1;
  for (let r = 0; r < skirtRings; r++) {
    for (let c = 0; c < skirtSegs; c++) {
      const a = r * sStride + c;
      const b = (r + 1) * sStride + c;
      const cIdx = (r + 1) * sStride + c + 1;
      const d = r * sStride + c + 1;
      skirtIndices.push(a, d, b, b, d, cIdx);
    }
  }
  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPositions, 3));
  skirtGeo.setIndex(skirtIndices);
  skirtGeo.computeVertexNormals();
  const skirt = new THREE.Mesh(skirtGeo, navyMat);
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  girl.add(skirt);

  // 2c. White Sailor Blouse + Clean Navy Back Square Sailor Collar Facing Camera!
  // NOTE: Girl faces local +Z, rotated PI away from camera, so girl's BACK is local -Z (facing camera!).
  const blouseGeo = createOrganicLoft(
    [[0, 0.89, 0], [0, 1.06, 0], [0, 1.24, 0], [0, 1.32, 0]],
    (t) => (t < 0.3 ? 0.112 + t * 0.04 : t < 0.82 ? 0.128 + Math.sin((t - 0.3) * 2.5) * 0.015 : 0.095),
    (t) => (t < 0.3 ? 0.088 + t * 0.032 : t < 0.82 ? 0.098 + Math.sin((t - 0.3) * 2.5) * 0.012 : 0.078),
    16,
    18
  );
  const blouse = new THREE.Mesh(blouseGeo, blouseMat);
  blouse.castShadow = true;
  blouse.receiveShadow = true;
  girl.add(blouse);

  // Continuous fitted trapezoid Sailor Collar cape draped cleanly over shoulders & back!
  const backCollar = new THREE.Mesh(new THREE.BoxGeometry(0.206, 0.142, 0.012), navyMat);
  backCollar.position.set(0, 1.242, -0.095);
  backCollar.rotation.x = 0.09;
  backCollar.castShadow = true;
  girl.add(backCollar);

  const bStripe1 = new THREE.Mesh(new THREE.BoxGeometry(0.198, 0.009, 0.014), stripeMat);
  bStripe1.position.set(0, 1.182, -0.098);
  bStripe1.rotation.x = 0.09;
  girl.add(bStripe1);

  // Relaxed Slightly-Bent Arms & Sleeves (organic relaxed shoulder/elbow bend!)
  for (const s of [-1, 1]) {
    const sleeveGeo = createOrganicLoft(
      [[s * 0.075, 1.275, 0.0], [s * 0.125, 1.225, 0.005], [s * 0.148, 1.10, 0.012]],
      (t) => 0.043 * (1 - t * 0.05),
      (t) => 0.041 * (1 - t * 0.05),
      12,
      12
    );
    const sleeve = new THREE.Mesh(sleeveGeo, blouseMat);
    sleeve.castShadow = true;
    girl.add(sleeve);

    const armGeo = createOrganicLoft(
      [[s * 0.142, 1.13, 0.01], [s * 0.156, 0.96, 0.006], [s * 0.146, 0.77, 0.036]],
      (t) => 0.024 * (1 - t * 0.25),
      (t) => 0.024 * (1 - t * 0.25),
      12,
      10
    );
    const arm = new THREE.Mesh(armGeo, skinMat);
    arm.castShadow = true;
    girl.add(arm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), skinMat);
    hand.scale.set(0.65, 1.35, 0.85);
    hand.position.set(s * 0.146, 0.752, 0.038);
    girl.add(hand);
  }

  // 2d. Head & Lush Natural Flowing Hair Cascading Asymmetrically Down Over Sailor Collar!
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.040, 0.11, 12), skinMat);
  neck.position.set(0, 1.355, 0);
  girl.add(neck);

  const gHead = new THREE.Mesh(new THREE.SphereGeometry(0.086, 22, 18), skinMat);
  gHead.scale.set(0.92, 1.06, 0.96);
  gHead.position.set(0, 1.462, 0.012);
  gHead.castShadow = true;
  girl.add(gHead);

  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.095, 24, 20), hairMat);
  hairCrown.scale.set(0.98, 1.06, 1.04);
  hairCrown.position.set(0, 1.472, -0.004);
  hairCrown.castShadow = true;
  girl.add(hairCrown);

  // Flowing varied hair tresses draping diagonally past sailor collar edge (matches step_15_shot_4!)
  for (let i = -5; i <= 5; i++) {
    const f = i / 5;
    const absF = Math.abs(f);
    // Natural wind sweep slightly toward -X (camera right) and organic uneven tips below collar top!
    const sway = (1 - absF) * -0.025 + Math.sin(i * 1.9) * 0.01;
    const bottomY = 1.05 + absF * 0.14 + (i % 2 === 0 ? 0.03 : -0.02);
    const strandGeo = createOrganicLoft(
      [
        [f * 0.066, 1.48 - absF * 0.02, -0.022 + absF * 0.012],
        [f * 0.078 + sway * 0.5, 1.33, -0.092 + absF * 0.024],
        [f * 0.068 + sway, bottomY, -0.108 + absF * 0.030]
      ],
      (t) => (0.022 + (1 - absF) * 0.010) * (1 - t * 0.82),
      (t) => 0.018 * (1 - t * 0.75),
      16,
      10,
      false
    );
    const sMesh = new THREE.Mesh(strandGeo, hairMat);
    sMesh.castShadow = true;
    girl.add(sMesh);
  }

  girl.position.set(0.14, 0.0, -0.68);
  girl.rotation.y = Math.PI - 0.14;
  root.add(girl);

  return {
    group: root,
    serow,
    girl,
    setClayMode(enabled) {
      root.traverse((obj) => {
        if (obj.userData.isFurShell) {
          obj.visible = !enabled;
        }
      });
    },
    update(time) {
      serow.position.y = Math.sin(time * 1.1) * 0.0025;
      headGroup.rotation.x = -0.06 + Math.sin(time * 0.8) * 0.012;
      girl.position.y = Math.sin(time * 0.95 + 1.1) * 0.0022;
    }
  };
}
