import * as THREE from 'three';

function seededRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createCrossedTuftGeometry(size = 1.0, flattenY = 1.0) {
  const planes = [
    new THREE.PlaneGeometry(size, size * flattenY),
    new THREE.PlaneGeometry(size, size * flattenY),
    new THREE.PlaneGeometry(size, size * flattenY)
  ];
  planes[1].rotateY(Math.PI / 3);
  planes[1].rotateZ(0.16);
  planes[2].rotateY(-Math.PI / 3);
  planes[2].rotateX(-0.18);

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let offset = 0;

  for (const p of planes) {
    const pos = p.attributes.position;
    const norm = p.attributes.normal;
    const uv = p.attributes.uv;
    const idx = p.index;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      uvs.push(uv.getX(i), uv.getY(i));
    }
    for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + offset);
    offset += pos.count;
    p.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

/**
 * Generates an alpha transparency map from puddle regions so wet rainwater basins reveal
 * real planar reflection cleanly underneath damp stone bricks.
 */
function createPuddleCutoutAlphaMap() {
  const S = 512;
  const rng = seededRng(8811);
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');

  // Mostly opaque damp bricks (light grey alpha ~0.88 for subtle damp glint everywhere)
  ctx.fillStyle = '#e0e0e0';
  ctx.fillRect(0, 0, S, S);

  // Soft irregular puddles letting crisp real reflections shine through central lane
  for (let i = 0; i < 36; i++) {
    const x = S * (0.22 + rng() * 0.56);
    const y = rng() * S;
    const rx = 20 + rng() * 44;
    const ry = 35 + rng() * 78;
    const g = ctx.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
    g.addColorStop(0.0, '#444444'); // clear watery mirror center
    g.addColorStop(0.65, '#8a8a8a');
    g.addColorStop(1.0, 'rgba(224,224,224,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 10.5);
  return tex;
}

/**
 * Photorealistic Intimate Japanese Cobblestone Alleyway (zero Reflector black artifacts, crisp wet PBR).
 */
export function buildAlleyEnvironment(tex) {
  const group = new THREE.Group();
  group.name = 'AlleyEnvironment';
  const rng = seededRng(2026);
  const animatedFoliage = [];

  // Damp Staggered Basalt Cobble Brick Surface + Wet Specular Puddle Reflection via PMREM envMap
  const cobbleMat = new THREE.MeshStandardMaterial({
    map: tex.cobble.map,
    bumpMap: tex.cobble.bumpMap,
    bumpScale: 0.036,
    roughnessMap: tex.cobble.roughnessMap,
    roughness: 0.62,
    metalness: 0.10,
    envMapIntensity: 1.55
  });
  const cobbleBed = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 36, 24, 48), cobbleMat);
  cobbleBed.rotation.x = -Math.PI / 2;
  cobbleBed.position.set(0, 0.005, -6.5);
  cobbleBed.receiveShadow = true;
  group.add(cobbleBed);

  // 3. Aged Flush Weathered Tenji Tactile Strip tucked into right gutter (X ≈ +1.18)
  const tenjiMat = new THREE.MeshStandardMaterial({
    map: tex.tenji.map,
    bumpMap: tex.tenji.bumpMap,
    bumpScale: 0.022,
    roughnessMap: tex.tenji.roughnessMap,
    roughness: 0.62,
    metalness: 0.06
  });
  const tenjiStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 32), tenjiMat);
  tenjiStrip.rotation.x = -Math.PI / 2;
  tenjiStrip.position.set(1.18, 0.011, -6.8);
  tenjiStrip.receiveShadow = true;
  group.add(tenjiStrip);

  // Dark wet concrete rain gutters & base curbs lining walls (walls at X = ±1.78)
  const curbMat = new THREE.MeshStandardMaterial({
    map: tex.cobble.map,
    bumpMap: tex.cobble.bumpMap,
    bumpScale: 0.018,
    color: 0x3b3f3c,
    roughness: 0.68
  });
  for (const cx of [-1.66, 1.66]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 34), curbMat);
    curb.position.set(cx, 0.055, -7.0);
    curb.receiveShadow = true;
    curb.castShadow = true;
    group.add(curb);
  }

  // 4. Low-Hugging Velvety 3D Moss Cushions growing organically in crevices & wall edges (1350 clusters)
  const mossGeo = createCrossedTuftGeometry(0.22, 0.34);
  const mossMat = new THREE.MeshStandardMaterial({
    map: tex.mossAtlas,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.94,
    metalness: 0.0
  });
  const mossPoints = [];
  for (let z = 5.4; z >= -20; z -= 0.18) {
    // Rich mossy border crowding both curb gutters & house base
    mossPoints.push({
      x: -1.56 + rng() * 0.34,
      y: 0.018 + rng() * 0.02,
      z: z + (rng() - 0.5) * 0.18,
      s: 0.65 + rng() * 0.95,
      sy: 0.5 + rng() * 0.5
    });
    if (rng() > 0.15) {
      mossPoints.push({
        x: 1.30 + rng() * 0.34,
        y: 0.018 + rng() * 0.02,
        z: z + (rng() - 0.5) * 0.18,
        s: 0.55 + rng() * 0.9,
        sy: 0.45 + rng() * 0.48
      });
    }
    // Delicate natural moss patches along wet center brick mortar joints (dense foreground detail!)
    const count = z > -5 ? 5 : 2;
    for (let k = 0; k < count; k++) {
      // Cluster tightly near subtle stone seams
      const seamX = -1.25 + Math.floor(rng() * 8) * 0.32 + (rng() - 0.5) * 0.05;
      mossPoints.push({
        x: seamX,
        y: 0.014 + rng() * 0.012,
        z: z + (rng() - 0.5) * 0.16,
        s: 0.32 + rng() * 0.58,
        sy: 0.35 + rng() * 0.42
      });
    }
  }

  const mossInst = new THREE.InstancedMesh(mossGeo, mossMat, mossPoints.length);
  mossInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  mossPoints.forEach((m, i) => {
    dummy.position.set(m.x, m.y, m.z);
    dummy.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
    dummy.scale.set(m.s, m.sy * m.s, m.s);
    dummy.updateMatrix();
    mossInst.setMatrixAt(i, dummy.matrix);
    const v = 0.55 + rng() * 0.55;
    col.setRGB(v * 0.85, v * 1.0, v * 0.65);
    mossInst.setColorAt(i, col);
  });
  mossInst.instanceMatrix.needsUpdate = true;
  if (mossInst.instanceColor) mossInst.instanceColor.needsUpdate = true;
  group.add(mossInst);

  // 5. Intimate Aged Timber Japanese Machiya Houses (dark Yakisugi, reflective lattice glass, kawara eaves)
  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.timber.map,
    bumpMap: tex.timber.bumpMap,
    bumpScale: 0.032,
    roughnessMap: tex.timber.roughnessMap,
    roughness: 0.86,
    metalness: 0.04
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x110e0c, roughness: 0.84, metalness: 0.06 });
  const tileMat = new THREE.MeshStandardMaterial({
    map: tex.kawara.map,
    bumpMap: tex.kawara.bumpMap,
    bumpScale: 0.026,
    roughness: 0.44,
    metalness: 0.16
  });
  const latticeWindowMat = new THREE.MeshStandardMaterial({
    map: tex.window.map,
    bumpMap: tex.window.bumpMap,
    bumpScale: 0.022,
    roughnessMap: tex.window.roughnessMap,
    roughness: 0.45,
    metalness: 0.14,
    envMapIntensity: 1.4
  });

  function buildMachiyaHouse(sideSign, zCenter, widthZ, height, wallJitter) {
    const g = new THREE.Group();
    const xWall = sideSign * (1.78 + wallJitter);
    const houseDepth = 2.6;
    const xBody = xWall + sideSign * (houseDepth * 0.5);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(houseDepth, 0.28, widthZ), curbMat);
    plinth.position.set(xBody, 0.14, zCenter);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(houseDepth, height, widthZ), woodMat);
    body.position.set(xBody, 0.28 + height * 0.5, zCenter);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const postCount = Math.max(2, Math.round(widthZ / 1.5) + 1);
    for (let c = 0; c < postCount; c++) {
      const cz = zCenter - widthZ * 0.5 + (c / (postCount - 1)) * widthZ;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, height + 0.25, 0.11), darkTrimMat);
      post.position.set(xWall - sideSign * 0.02, 0.28 + height * 0.5, cz);
      post.castShadow = true;
      g.add(post);
    }

    // Horizontal timber beams
    for (const by of [2.25, height + 0.22]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, widthZ + 0.06), darkTrimMat);
      beam.position.set(xWall - sideSign * 0.03, by, zCenter);
      beam.castShadow = true;
      g.add(beam);
    }

    // Sliding wood-lattice glass entrance
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.85, Math.min(1.65, widthZ * 0.46)), latticeWindowMat);
    door.position.set(xWall - sideSign * 0.015, 1.20, zCenter - widthZ * 0.12);
    door.receiveShadow = true;
    g.add(door);

    // 2nd floor lattice window
    const upWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.15, Math.min(1.75, widthZ * 0.48)), latticeWindowMat);
    upWin.position.set(xWall - sideSign * 0.015, 3.25, zCenter + widthZ * 0.08);
    g.add(upWin);

    // Lower pent roof (Hisashi) overhanging narrow alley
    const lowerEave = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, widthZ + 0.14), tileMat);
    lowerEave.position.set(xWall - sideSign * 0.30, 2.38, zCenter);
    lowerEave.rotation.z = sideSign * 0.30;
    lowerEave.castShadow = true;
    lowerEave.receiveShadow = true;
    g.add(lowerEave);

    // Main overhanging upper Kawara roof
    const upperEave = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.15, widthZ + 0.2), tileMat);
    upperEave.position.set(xWall - sideSign * 0.36, height + 0.36, zCenter);
    upperEave.rotation.z = sideSign * 0.34;
    upperEave.castShadow = true;
    g.add(upperEave);

    // Rain downspout pipe & electrical conduit detail
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, height + 0.2, 8), darkTrimMat);
    pipe.position.set(xWall - sideSign * 0.06, (height + 0.2) * 0.5, zCenter + widthZ * 0.42);
    g.add(pipe);

    return g;
  }

  // Asymmetric stepped townhouses framing left & right
  group.add(buildMachiyaHouse(-1, 3.4, 4.4, 4.3, 0.04));
  group.add(buildMachiyaHouse(-1, -1.6, 5.0, 4.9, -0.04));
  group.add(buildMachiyaHouse(-1, -7.2, 5.6, 4.5, 0.05));
  group.add(buildMachiyaHouse(-1, -13.8, 6.8, 5.1, 0.0));

  group.add(buildMachiyaHouse(1, 3.0, 4.6, 4.6, 0.02));
  group.add(buildMachiyaHouse(1, -2.0, 5.2, 4.2, -0.05));
  group.add(buildMachiyaHouse(1, -7.8, 5.8, 5.0, 0.04));
  group.add(buildMachiyaHouse(1, -14.2, 6.6, 4.7, 0.0));

  // Alley Horizon End Structure
  const backStructure = new THREE.Mesh(new THREE.BoxGeometry(5.5, 5.2, 1.8), woodMat);
  backStructure.position.set(0.2, 2.6, -21.5);
  group.add(backStructure);

  // 6. Alleyway Street Clutter (AC Units, Meter Boxes, Planters & Vintage Bicycle on Left)
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x5c6360, roughness: 0.52, metalness: 0.45 });
  const grillMat = new THREE.MeshStandardMaterial({ color: 0x101312, roughness: 0.72 });
  for (const [x, y, z, side] of [[-1.56, 0.42, -0.65, -1], [1.56, 0.42, -4.6, 1]]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.52, 0.72), metalMat);
    ac.position.set(x, y, z);
    ac.castShadow = true;
    ac.receiveShadow = true;
    group.add(ac);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 16), grillMat);
    fan.rotation.z = Math.PI / 2;
    fan.position.set(x - side * 0.13, y, z);
    group.add(fan);
  }

  // Aged utility meter boxes on right wall
  const meter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.28), metalMat);
  meter.position.set(1.66, 1.55, 0.45);
  group.add(meter);

  // Ceramic planters
  const potMat = new THREE.MeshStandardMaterial({ color: 0x382820, roughness: 0.78 });
  for (const [px, pz, r] of [[1.52, 1.25, 0.14], [1.54, 0.85, 0.11], [-1.52, -1.9, 0.13]]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.75, r * 1.35, 12), potMat);
    pot.position.set(px, r * 0.68, pz);
    pot.castShadow = true;
    group.add(pot);
    const sprig = new THREE.Mesh(createCrossedTuftGeometry(r * 2.5, 0.95), mossMat);
    sprig.position.set(px, r * 1.48, pz);
    group.add(sprig);
  }

  // Vintage Japanese bicycle leaned against left wall (matches step_15_shot_4 background left silhouette!)
  const bike = new THREE.Group();
  const bikeMetalMat = new THREE.MeshStandardMaterial({ color: 0x161b19, roughness: 0.44, metalness: 0.68 });
  for (const wz of [-0.48, 0.48]) {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.024, 10, 22), grillMat);
    tire.rotation.y = Math.PI / 2;
    tire.position.set(0, 0.30, wz);
    tire.castShadow = true;
    bike.add(tire);
  }
  const bars = [
    [[0, 0.30, -0.48], [0, 0.56, -0.12], 0.014],
    [[0, 0.56, -0.12], [0, 0.60, 0.35], 0.015],
    [[0, 0.30, 0.48], [0, 0.70, 0.31], 0.014],
    [[0, 0.66, -0.16], [0, 0.30, -0.02], 0.015],
    [[0, 0.30, -0.02], [0, 0.60, 0.35], 0.015]
  ];
  for (const [p1, p2, rad] of bars) {
    const curve = new THREE.LineCurve3(new THREE.Vector3(...p1), new THREE.Vector3(...p2));
    bike.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 4, rad, 6, false), bikeMetalMat));
  }
  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.38, 8), metalMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 0.74, 0.31);
  bike.add(handlebar);
  bike.position.set(-1.46, 0.0, -2.65);
  bike.rotation.set(0, 0.14, -0.14);
  group.add(bike);

  // 7. Utility Poles & Fine Crisscrossing Power Cables (Crisp Silhouette Through Sunbeam Canopy!)
  const poleMat = new THREE.MeshStandardMaterial({
    map: tex.bark.map,
    bumpMap: tex.bark.bumpMap,
    bumpScale: 0.02,
    color: 0x1c1814,
    roughness: 0.92
  });
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x090b0a, roughness: 0.6 });

  for (const [px, pz] of [[-1.58, -1.6], [1.58, -4.4], [-1.58, -8.8], [1.58, 1.2]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 7.2, 10), poleMat);
    pole.position.set(px, 3.6, pz);
    pole.castShadow = true;
    group.add(pole);
  }

  function addCatenaryWire(p1, p2, sag, r = 0.0065) {
    const mid = p1.clone().add(p2).multiplyScalar(0.5);
    mid.y -= sag;
    const wire = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p1, mid, p2), 18, r, 6, false),
      wireMat
    );
    wire.castShadow = true;
    group.add(wire);
  }
  addCatenaryWire(new THREE.Vector3(-1.52, 3.25, -0.8), new THREE.Vector3(1.52, 3.45, 0.8), 0.28);
  addCatenaryWire(new THREE.Vector3(-1.48, 3.52, -2.0), new THREE.Vector3(1.48, 3.28, -4.4), 0.34);
  addCatenaryWire(new THREE.Vector3(-1.55, 3.12, 1.6), new THREE.Vector3(1.52, 3.38, 0.6), 0.24);
  addCatenaryWire(new THREE.Vector3(-1.48, 3.72, -6.5), new THREE.Vector3(1.48, 3.55, -3.5), 0.35);
  addCatenaryWire(new THREE.Vector3(-1.48, 3.32, -3.2), new THREE.Vector3(1.52, 3.48, -1.5), 0.22);
  addCatenaryWire(new THREE.Vector3(-1.50, 3.85, -1.4), new THREE.Vector3(1.50, 3.70, 0.4), 0.26);

  // 8. Gnarled Overhanging Boughs & Fine Backlit Botanical Leaf Canopy
  const barkMat = new THREE.MeshStandardMaterial({
    map: tex.bark.map,
    bumpMap: tex.bark.bumpMap,
    bumpScale: 0.04,
    roughness: 0.92
  });

  const branchTips = [];
  function addBranch(points, r0, r1) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const segs = 14;
    const geo = new THREE.TubeGeometry(curve, segs, r0, 8, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ringIdx = Math.floor(i / 9);
      const t = Math.min(1, ringIdx / segs);
      const center = curve.getPointAt(t);
      const sc = (r0 * (1 - t) + r1 * t) / r0;
      pos.setXYZ(
        i,
        center.x + (pos.getX(i) - center.x) * sc,
        center.y + (pos.getY(i) - center.y) * sc,
        center.z + (pos.getZ(i) - center.z) * sc
      );
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, barkMat);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    branchTips.push(points[points.length - 1]);
    branchTips.push(points[Math.max(0, points.length - 2)]);
  }

  addBranch([[-2.1, 0.0, -0.4], [-1.75, 2.35, -0.2], [-1.05, 3.35, 0.4], [-0.15, 3.85, 0.95]], 0.18, 0.04);
  addBranch([[-1.75, 2.35, -0.2], [-1.15, 3.15, -1.5], [-0.15, 3.65, -2.2]], 0.11, 0.03);
  addBranch([[-2.0, 1.8, 2.2], [-1.3, 3.05, 1.8], [-0.35, 3.75, 2.2]], 0.14, 0.035);
  addBranch([[-1.9, 2.2, -5.2], [-1.0, 3.4, -4.8], [0.25, 3.9, -4.4]], 0.15, 0.035);

  addBranch([[2.1, 0.0, 0.5], [1.7, 2.45, 0.3], [0.95, 3.45, 0.8], [0.15, 4.0, 1.25]], 0.18, 0.04);
  addBranch([[1.7, 2.45, 0.3], [1.05, 3.30, -1.2], [0.35, 3.85, -2.1]], 0.11, 0.03);
  addBranch([[1.95, 2.2, -4.0], [0.95, 3.55, -3.6], [-0.15, 4.05, -3.3]], 0.14, 0.035);
  addBranch([[1.95, 2.0, -8.5], [0.90, 3.45, -8.0], [-0.45, 3.95, -7.4]], 0.14, 0.035);

  // Fine Delicate Foliage Sprigs (smaller subtle leaves + deep dark shadows + golden backlit aperture!)
  const foliageGeo = createCrossedTuftGeometry(0.92, 0.82);
  const foliageMat = new THREE.MeshStandardMaterial({
    map: tex.leafAtlas,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.74,
    metalness: 0.02
  });
  foliageMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
      #include <emissivemap_fragment>
      float sunUp = clamp((vNormal.y * 0.5 + 0.5), 0.0, 1.0);
      totalEmissiveRadiance += diffuseColor.rgb * vec3(0.46, 0.58, 0.14) * sunUp * 0.52;
      `
    );
  };

  const leaves = [];
  for (const tip of branchTips) {
    for (let k = 0; k < 22; k++) {
      const lx = tip[0] + (rng() - 0.5) * 1.55;
      const ly = tip[1] + (rng() - 0.32) * 1.15;
      const lz = tip[2] + (rng() - 0.5) * 1.75;
      if (Math.abs(lx - 0.08) < 0.36 && lz > -1.0 && lz < 0.6 && ly < 3.95) continue;
      leaves.push({
        x: lx,
        y: Math.max(2.75, ly),
        z: lz,
        s: 0.72 + rng() * 0.78,
        sunLit: ly > 3.45 || Math.abs(lx) < 0.75
      });
    }
  }
  for (let i = 0; i < 95; i++) {
    const z = 3.8 - rng() * 19.0;
    const x = (rng() - 0.5) * 4.2;
    const y = 3.55 + rng() * 1.55;
    if (Math.abs(x - 0.08) < 0.32 && z > -1.2 && z < 0.4 && y < 4.55) continue;
    leaves.push({ x, y, z, s: 0.85 + rng() * 0.88, sunLit: y > 3.85 || Math.abs(x) < 0.85 });
  }
  for (let i = 0; i < 24; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    leaves.push({
      x: side * (0.85 + rng() * 0.88),
      y: 2.68 + rng() * 0.65,
      z: 1.5 + rng() * 1.6,
      s: 0.55 + rng() * 0.45,
      sunLit: false // Dark dramatic foreground silhouette leaves!
    });
  }

  const foliageInst = new THREE.InstancedMesh(foliageGeo, foliageMat, leaves.length);
  foliageInst.castShadow = true;
  foliageInst.receiveShadow = true;
  leaves.forEach((f, i) => {
    dummy.position.set(f.x, f.y, f.z);
    dummy.rotation.set(rng() * Math.PI, rng() * Math.PI * 2, rng() * Math.PI);
    dummy.scale.setScalar(f.s);
    dummy.updateMatrix();
    foliageInst.setMatrixAt(i, dummy.matrix);

    if (f.sunLit) {
      col.setRGB(0.98 + rng() * 0.25, 1.12 + rng() * 0.2, 0.44 + rng() * 0.18);
    } else {
      col.setRGB(0.42 + rng() * 0.20, 0.58 + rng() * 0.22, 0.34 + rng() * 0.14);
    }
    foliageInst.setColorAt(i, col);
    animatedFoliage.push({
      index: i,
      basePos: new THREE.Vector3(f.x, f.y, f.z),
      baseRot: dummy.rotation.clone(),
      scale: f.s,
      phase: rng() * Math.PI * 2
    });
  });
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  group.add(foliageInst);

  // Deeper low roadside shrubs
  for (let i = 0; i < 22; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const bush = new THREE.Mesh(createCrossedTuftGeometry(0.55 + rng() * 0.35, 0.68), foliageMat);
    bush.position.set(side * (1.42 + rng() * 0.18), 0.26 + rng() * 0.18, -3.5 - rng() * 13);
    bush.rotation.y = rng() * Math.PI;
    bush.castShadow = true;
    bush.receiveShadow = true;
    group.add(bush);
  }

  return {
    group,
    setClayMode() {},
    update(time) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      const s = new THREE.Vector3();
      for (let i = 0; i < animatedFoliage.length; i++) {
        const f = animatedFoliage[i];
        const sway = Math.sin(time * 1.15 + f.phase) * 0.04;
        e.set(f.baseRot.x + sway * 0.6, f.baseRot.y + sway, f.baseRot.z + sway * 0.4);
        q.setFromEuler(e);
        s.setScalar(f.scale);
        m.compose(
          new THREE.Vector3(
            f.basePos.x + Math.sin(time * 0.85 + f.phase) * 0.018,
            f.basePos.y + Math.cos(time * 1.1 + f.phase) * 0.01,
            f.basePos.z
          ),
          q,
          s
        );
        foliageInst.setMatrixAt(f.index, m);
      }
      foliageInst.instanceMatrix.needsUpdate = true;
    }
  };
}
