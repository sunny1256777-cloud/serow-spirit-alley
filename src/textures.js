import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')];
}

function finalizeTexture(canvas, { color = true, repeat = [1, 1], anisotropy = 12 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = anisotropy;
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 2048x2048 Wet Japanese Cobble Brick & Rainwater Puddle PBR Set (matches Plane.014 realism).
 * Crisp staggered basalt brick tiles, dark wet mortar crevices, mossy seam grime & mirror puddle mask.
 */
export function createWetCobbleAlleyMaps() {
  const S = 1024;
  const rng = mulberry32(7013);
  const [cCol, ctxC] = makeCanvas(S, S);
  const [cBump, ctxB] = makeCanvas(S, S);
  const [cRough, ctxR] = makeCanvas(S, S);

  // Dark deep wet mortar groove base
  ctxC.fillStyle = '#0e120f';
  ctxC.fillRect(0, 0, S, S);
  ctxB.fillStyle = '#181818';
  ctxB.fillRect(0, 0, S, S);
  ctxR.fillStyle = '#484848'; // damp mortar
  ctxR.fillRect(0, 0, S, S);

  // Narrow tightly-laid brick flagstones (10 columns x 14 rows per repeat tile)
  const cols = 10;
  const rows = 14;
  const cw = S / cols;
  const rh = S / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.45);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset + 2.5;
      const y = r * rh + 2.5;
      const w = cw - 5;
      const h = rh - 5;

      // Rich natural basalt / slate variation (dark wet greys, warm charcoal, cool mossy blue-grey)
      const base = 42 + Math.floor(rng() * 34);
      const rCol = base + Math.floor((rng() - 0.5) * 8);
      const gCol = base + Math.floor(rng() * 7);
      const bCol = base + Math.floor((rng() - 0.4) * 6);

      ctxC.fillStyle = `rgb(${rCol},${gCol},${bCol})`;
      ctxC.fillRect(x, y, w, h);

      // Slightly higher center brick crown for crisp beveled brick lighting
      const bg = ctxB.createLinearGradient(x, y, x, y + h);
      bg.addColorStop(0.0, '#787878');
      bg.addColorStop(0.12, '#bcbcbc');
      bg.addColorStop(0.88, '#b4b4b4');
      bg.addColorStop(1.0, '#6a6a6a');
      ctxB.fillStyle = bg;
      ctxB.fillRect(x, y, w, h);

      // Fine rock mineral pitting inside each brick
      for (let k = 0; k < 28; k++) {
        const px = x + rng() * w;
        const py = y + rng() * h;
        const pr = 1 + rng() * 3.5;
        const dark = rng() > 0.45;
        ctxC.fillStyle = dark ? 'rgba(10,12,11,0.34)' : 'rgba(128,136,128,0.22)';
        ctxC.fillRect(px, py, pr, pr);
        ctxB.fillStyle = dark ? 'rgba(30,30,30,0.4)' : 'rgba(220,220,220,0.3)';
        ctxB.fillRect(px, py, pr, pr);
      }

      // Per-brick moisture roughness variation (keeps wet sheen realistic without blinding laser glare)
      const rr = 96 + Math.floor(rng() * 82);
      ctxR.fillStyle = `rgb(${rr},${rr},${rr})`;
      ctxR.fillRect(x, y, w, h);
    }
  }

  // Mossy damp grime along brick seams
  for (let i = 0; i < 1200; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const rad = 3 + rng() * 14;
    ctxC.fillStyle = `rgba(${28 + Math.floor(rng() * 18)},${46 + Math.floor(rng() * 24)},${18 + Math.floor(rng() * 10)},0.22)`;
    ctxC.beginPath();
    ctxC.arc(x, y, rad, 0, Math.PI * 2);
    ctxC.fill();
  }

  // Soft wet rainwater puddle sheen belts (matte enough to avoid harsh blown-out white strips)
  for (let i = 0; i < 38; i++) {
    const x = S * (0.2 + rng() * 0.6);
    const y = rng() * S;
    const rx = 28 + rng() * 68;
    const ry = 45 + rng() * 110;

    const rg = ctxR.createRadialGradient(x, y, 4, x, y, Math.max(rx, ry));
    rg.addColorStop(0, 'rgba(54,54,54,0.92)');
    rg.addColorStop(0.6, 'rgba(72,72,72,0.75)');
    rg.addColorStop(1, 'rgba(110,110,110,0)');
    ctxR.fillStyle = rg;
    ctxR.beginPath();
    ctxR.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
    ctxR.fill();

    ctxC.fillStyle = 'rgba(10,13,11,0.34)';
    ctxC.beginPath();
    ctxC.ellipse(x, y, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
    ctxC.fill();

    ctxB.fillStyle = 'rgba(148,148,148,0.52)';
    ctxB.beginPath();
    ctxB.ellipse(x, y, rx * 0.8, ry * 0.8, 0, 0, Math.PI * 2);
    ctxB.fill();
  }

  return {
    map: finalizeTexture(cCol, { color: true, repeat: [2.2, 10.5] }),
    bumpMap: finalizeTexture(cBump, { color: false, repeat: [2.2, 10.5] }),
    roughnessMap: finalizeTexture(cRough, { color: false, repeat: [2.2, 10.5] })
  };
}

/**
 * Weathered mossy Japanese Tenji tactile paving tiles (aged muted ochre-gold tucked in grime).
 */
export function createWeatheredTenjiMaps() {
  const S = 512;
  const rng = mulberry32(411);
  const [cCol, ctxC] = makeCanvas(S, S);
  const [cBump, ctxB] = makeCanvas(S, S);
  const [cRough, ctxR] = makeCanvas(S, S);

  ctxC.fillStyle = '#755f23';
  ctxC.fillRect(0, 0, S, S);
  ctxB.fillStyle = '#626262';
  ctxB.fillRect(0, 0, S, S);
  ctxR.fillStyle = '#5c5c5c';
  ctxR.fillRect(0, 0, S, S);

  // Heavy urban weather stain & moss streaks
  for (let i = 0; i < 650; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = 4 + rng() * 20;
    ctxC.fillStyle = rng() > 0.45 ? 'rgba(22,26,18,0.28)' : 'rgba(145,118,44,0.16)';
    ctxC.beginPath();
    ctxC.arc(x, y, r, 0, Math.PI * 2);
    ctxC.fill();
  }

  const step = S / 5;
  for (let gy = 0; gy < 5; gy++) {
    for (let gx = 0; gx < 5; gx++) {
      const cx = step * (gx + 0.5);
      const cy = step * (gy + 0.5);
      const r = step * 0.24;

      const bg = ctxB.createRadialGradient(cx, cy, 2, cx, cy, r);
      bg.addColorStop(0, '#ededed');
      bg.addColorStop(0.7, '#aeaeae');
      bg.addColorStop(1, '#444444');
      ctxB.fillStyle = bg;
      ctxB.beginPath();
      ctxB.arc(cx, cy, r, 0, Math.PI * 2);
      ctxB.fill();

      ctxC.fillStyle = rng() > 0.3 ? 'rgba(174,140,48,0.72)' : 'rgba(116,96,38,0.68)';
      ctxC.beginPath();
      ctxC.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
      ctxC.fill();
    }
  }

  ctxC.strokeStyle = 'rgba(12,15,11,0.8)';
  ctxC.lineWidth = 10;
  ctxC.strokeRect(5, 5, S - 10, S - 10);

  return {
    map: finalizeTexture(cCol, { color: true, repeat: [1, 24] }),
    bumpMap: finalizeTexture(cBump, { color: false, repeat: [1, 24] }),
    roughnessMap: finalizeTexture(cRough, { color: false, repeat: [1, 24] })
  };
}

/**
 * Rich aged dark charred cedar planks (Yakisugi) with deep crevices & subtle mossy damp stain.
 */
export function createAgedTimberMaps() {
  const S = 1024;
  const rng = mulberry32(558);
  const [cCol, ctxC] = makeCanvas(S, S);
  const [cBump, ctxB] = makeCanvas(S, S);
  const [cRough, ctxR] = makeCanvas(S, S);

  ctxC.fillStyle = '#251d18';
  ctxC.fillRect(0, 0, S, S);
  ctxB.fillStyle = '#7c7c7c';
  ctxB.fillRect(0, 0, S, S);
  ctxR.fillStyle = '#b4b4b4';
  ctxR.fillRect(0, 0, S, S);

  const planks = 16;
  const pw = S / planks;
  for (let i = 0; i < planks; i++) {
    const x = i * pw;
    const base = 34 + Math.floor(rng() * 18);
    ctxC.fillStyle = `rgb(${base + 8},${base + 4},${base})`;
    ctxC.fillRect(x, 0, pw - 2, S);

    for (let s = 0; s < 65; s++) {
      const gx = x + 2 + rng() * (pw - 5);
      const dark = rng() > 0.42;
      ctxC.fillStyle = dark ? 'rgba(4,3,3,0.52)' : 'rgba(46,38,31,0.32)';
      ctxC.fillRect(gx, 0, 1 + rng() * 2, S);
      ctxB.fillStyle = dark ? 'rgba(38,38,38,0.42)' : 'rgba(166,166,166,0.32)';
      ctxB.fillRect(gx, 0, 1 + rng() * 1.8, S);
    }

    ctxC.fillStyle = '#050404';
    ctxC.fillRect(x + pw - 3, 0, 3, S);
    ctxB.fillStyle = '#101010';
    ctxB.fillRect(x + pw - 3, 0, 3, S);
  }

  for (let i = 0; i < 280; i++) {
    const x = rng() * S;
    const y = S * (0.45 + rng() * 0.55);
    ctxC.fillStyle = `rgba(34,52,22,${0.08 + rng() * 0.14})`;
    ctxC.beginPath();
    ctxC.arc(x, y, 5 + rng() * 18, 0, Math.PI * 2);
    ctxC.fill();
  }

  return {
    map: finalizeTexture(cCol, { color: true, repeat: [2, 1] }),
    bumpMap: finalizeTexture(cBump, { color: false, repeat: [2, 1] }),
    roughnessMap: finalizeTexture(cRough, { color: false, repeat: [2, 1] })
  };
}

/**
 * Weathered Kawara ceramic wave roof tiles.
 */
export function createKawaraMaps() {
  const S = 512;
  const rng = mulberry32(612);
  const [cCol, ctxC] = makeCanvas(S, S);
  const [cBump, ctxB] = makeCanvas(S, S);

  ctxC.fillStyle = '#181b1d';
  ctxC.fillRect(0, 0, S, S);
  ctxB.fillStyle = '#686868';
  ctxB.fillRect(0, 0, S, S);

  const cols = 12;
  const rows = 12;
  const cw = S / cols;
  const rh = S / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const y = r * rh;
      const g = ctxC.createLinearGradient(x, y, x + cw, y);
      g.addColorStop(0, '#0c0e0f');
      g.addColorStop(0.45, '#2b3236');
      g.addColorStop(1, '#0b0d0e');
      ctxC.fillStyle = g;
      ctxC.fillRect(x, y, cw, rh);

      const bg = ctxB.createLinearGradient(x, y, x + cw, y);
      bg.addColorStop(0, '#222222');
      bg.addColorStop(0.5, '#ededed');
      bg.addColorStop(1, '#222222');
      ctxB.fillStyle = bg;
      ctxB.fillRect(x, y, cw, rh);

      if (rng() > 0.7) {
        ctxC.fillStyle = 'rgba(42,60,26,0.22)';
        ctxC.beginPath();
        ctxC.arc(x + cw * rng(), y + rh * 0.85, 5 + rng() * 9, 0, Math.PI * 2);
        ctxC.fill();
      }
    }
  }

  return {
    map: finalizeTexture(cCol, { color: true, repeat: [4, 2] }),
    bumpMap: finalizeTexture(cBump, { color: false, repeat: [4, 2] })
  };
}

/**
 * Dark traditional wooden lattice & muted shaded glass/shoji doors (no bright neon panels!).
 */
export function createMachiaWindowMaps() {
  const S = 512;
  const rng = mulberry32(691);
  const [cCol, ctxC] = makeCanvas(S, S);
  const [cBump, ctxB] = makeCanvas(S, S);
  const [cRough, ctxR] = makeCanvas(S, S);

  // Dark interior reflected glass / shaded dusk interior
  ctxC.fillStyle = '#1b221f';
  ctxC.fillRect(0, 0, S, S);
  ctxB.fillStyle = '#606060';
  ctxB.fillRect(0, 0, S, S);
  ctxR.fillStyle = '#181818'; // glossy glass panes!
  ctxR.fillRect(0, 0, S, S);

  // Faint sky sheen across upper panes
  const g = ctxC.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, 'rgba(130,158,136,0.22)');
  g.addColorStop(1, 'rgba(20,24,22,0.08)');
  ctxC.fillStyle = g;
  ctxC.fillRect(0, 0, S, S);

  // Crisp cedar lattice bars
  ctxC.fillStyle = '#1c1510';
  ctxB.fillStyle = '#dcdcdc';
  ctxR.fillStyle = '#d4d4d4';

  const frame = 26;
  ctxC.fillRect(0, 0, S, frame);
  ctxC.fillRect(0, S - frame, S, frame);
  ctxC.fillRect(0, 0, frame, S);
  ctxC.fillRect(S - frame, 0, frame, S);

  for (let i = 1; i < 6; i++) {
    const x = (S / 6) * i - 4;
    ctxC.fillRect(x, 0, 8, S);
    ctxB.fillRect(x, 0, 8, S);
    ctxR.fillRect(x, 0, 8, S);
  }
  for (let j = 1; j < 7; j++) {
    const y = (S / 7) * j - 4;
    ctxC.fillRect(0, y, S, 8);
    ctxB.fillRect(0, y, S, 8);
    ctxR.fillRect(0, y, S, 8);
  }

  for (let i = 0; i < 180; i++) {
    ctxC.fillStyle = `rgba(38,48,30,${rng() * 0.14})`;
    ctxC.fillRect(rng() * S, rng() * S, 8, 2);
  }

  return {
    map: finalizeTexture(cCol, { color: true }),
    bumpMap: finalizeTexture(cBump, { color: false }),
    roughnessMap: finalizeTexture(cRough, { color: false })
  };
}

/**
 * 2048x2048 Botanical Fine-Twig Leaf Spray Atlas (380+ crisp small serrated Japanese leaves & twigs).
 * Eliminates chunky cartoon leaf blobs!
 */
export function createDelicateLeafSprigAtlas() {
  const S = 1024;
  const rng = mulberry32(909);
  const [cCol, ctxC] = makeCanvas(S, S);
  ctxC.clearRect(0, 0, S, S);

  // Delicate dark branching twig skeleton first
  ctxC.strokeStyle = '#1e1912';
  for (let b = 0; b < 22; b++) {
    ctxC.lineWidth = 2.0 + rng() * 3.5;
    const x0 = S * (0.25 + rng() * 0.5);
    const y0 = S * (0.55 + rng() * 0.35);
    const x1 = S * (0.08 + rng() * 0.84);
    const y1 = S * (0.08 + rng() * 0.52);
    ctxC.beginPath();
    ctxC.moveTo(x0, y0);
    ctxC.quadraticCurveTo((x0 + x1) * 0.5 + (rng() - 0.5) * 140, (y0 + y1) * 0.5 - 60, x1, y1);
    ctxC.stroke();
  }

  function paintFineLeaf(cx, cy, len, wid, angle, shade) {
    ctxC.save();
    ctxC.translate(cx, cy);
    ctxC.rotate(angle);

    let top;
    let bot;
    if (shade < 0.28) {
      top = '#95b93a';
      bot = '#4e6f1e';
    } else if (shade < 0.65) {
      top = '#537e26';
      bot = '#274312';
    } else {
      top = '#274516';
      bot = '#112209';
    }

    const g = ctxC.createLinearGradient(0, -len * 0.5, 0, len * 0.5);
    g.addColorStop(0, top);
    g.addColorStop(1, bot);
    ctxC.fillStyle = g;

    ctxC.beginPath();
    ctxC.moveTo(0, len * 0.52);
    ctxC.bezierCurveTo(wid * 0.9, len * 0.22, wid * 0.65, -len * 0.15, 0, -len * 0.55);
    ctxC.bezierCurveTo(-wid * 0.65, -len * 0.15, -wid * 0.9, len * 0.22, 0, len * 0.52);
    ctxC.closePath();
    ctxC.fill();

    ctxC.strokeStyle = 'rgba(182,212,92,0.28)';
    ctxC.lineWidth = 0.85;
    ctxC.beginPath();
    ctxC.moveTo(0, len * 0.42);
    ctxC.lineTo(0, -len * 0.42);
    ctxC.stroke();
    ctxC.restore();
  }

  // 390 crisp, fine ovate botanical leaves (1/2 scale of old cartoon leaves!)
  for (let i = 0; i < 390; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.pow(rng(), 0.58) * (S * 0.44);
    const cx = S * 0.5 + Math.cos(a) * r;
    const cy = S * 0.49 + Math.sin(a) * r * 0.9;
    const s = 0.55 + rng() * 0.68;
    const shade = cy < S * 0.55 ? rng() * 0.72 : 0.2 + rng() * 0.8;
    paintFineLeaf(cx, cy, 42 * s, 16 * s, a + (rng() - 0.5) * 1.4, shade);
  }

  const tex = finalizeTexture(cCol, { color: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Low-profile natural moss cluster atlas (olive-emerald velvety micro-tufts).
 */
export function createNaturalMossAtlas() {
  const S = 512;
  const rng = mulberry32(838);
  const [cCol, ctxC] = makeCanvas(S, S);
  ctxC.clearRect(0, 0, S, S);

  for (let i = 0; i < 650; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.74) * (S * 0.42);
    const x = S * 0.5 + Math.cos(a) * rad;
    const y = S * 0.52 + Math.sin(a) * rad * 0.85;
    const r = 4 + rng() * 11;
    const t = rng();
    ctxC.fillStyle = t > 0.72 ? '#6b9124' : t > 0.32 ? '#3e6119' : '#1b310b';
    ctxC.beginPath();
    ctxC.arc(x, y, r, 0, Math.PI * 2);
    ctxC.fill();
  }

  const tex = finalizeTexture(cCol, { color: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Furrowed gnarled dark tree bark with subtle lichen patches.
 */
export function createBarkMaps() {
  const S = 512;
  const rng = mulberry32(404);
  const [cCol, ctxC] = makeCanvas(S, S);
  const [cBump, ctxB] = makeCanvas(S, S);

  ctxC.fillStyle = '#1b1713';
  ctxC.fillRect(0, 0, S, S);
  ctxB.fillStyle = '#6c6c6c';
  ctxB.fillRect(0, 0, S, S);

  for (let i = 0; i < 280; i++) {
    const x = rng() * S;
    const w = 1.5 + rng() * 5;
    const dark = rng() > 0.45;
    ctxC.fillStyle = dark ? 'rgba(8,7,6,0.62)' : 'rgba(54,46,36,0.38)';
    ctxC.fillRect(x, 0, w, S);
    ctxB.fillStyle = dark ? 'rgba(24,24,24,0.65)' : 'rgba(205,205,205,0.45)';
    ctxB.fillRect(x, 0, w, S);
  }

  for (let i = 0; i < 110; i++) {
    ctxC.fillStyle = 'rgba(46,68,24,0.28)';
    ctxC.beginPath();
    ctxC.arc(rng() * S, rng() * S, 6 + rng() * 16, 0, Math.PI * 2);
    ctxC.fill();
  }

  return {
    map: finalizeTexture(cCol, { color: true, repeat: [2, 5] }),
    bumpMap: finalizeTexture(cBump, { color: false, repeat: [2, 5] })
  };
}

/**
 * Fine anisotropic hair strands + fabric weave texture for Girl & Clothing realism.
 */
export function createHairAndClothMaps() {
  const S = 512;
  const rng = mulberry32(1203);
  const [cCol, ctxC] = makeCanvas(S, S);
  const [cBump, ctxB] = makeCanvas(S, S);

  ctxC.fillStyle = '#1d1411';
  ctxC.fillRect(0, 0, S, S);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, S, S);

  for (let i = 0; i < 900; i++) {
    const x = rng() * S;
    const w = 1 + rng() * 1.8;
    const hi = rng() > 0.62;
    ctxC.fillStyle = hi ? 'rgba(68,46,36,0.36)' : 'rgba(11,7,6,0.45)';
    ctxC.fillRect(x, 0, w, S);
    const bv = hi ? 185 : 58;
    ctxB.fillStyle = `rgba(${bv},${bv},${bv},0.44)`;
    ctxB.fillRect(x, 0, w, S);
  }

  return {
    map: finalizeTexture(cCol, { color: true, repeat: [2, 1] }),
    bumpMap: finalizeTexture(cBump, { color: false, repeat: [2, 1] })
  };
}

/**
 * Fine anisotropic cream-taupe animal hair coat texture + directional comb bump map for Serow.
 */
export function createSerowCoatMaps() {
  const S = 512;
  const rng = mulberry32(3319);
  const [cCol, ctxC] = makeCanvas(S, S);
  const [cBump, ctxB] = makeCanvas(S, S);

  ctxC.fillStyle = '#ddd6c7';
  ctxC.fillRect(0, 0, S, S);
  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, S, S);

  // Subtle organic coat patches (warm cream, muted ash, fawn undertones)
  for (let i = 0; i < 320; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = 10 + rng() * 34;
    ctxC.fillStyle =
      rng() > 0.5 ? 'rgba(240,234,220,0.16)' : 'rgba(148,142,126,0.14)';
    ctxC.beginPath();
    ctxC.arc(x, y, r, 0, Math.PI * 2);
    ctxC.fill();
  }

  // Soft natural animal hair blend (sleek continuous fibers without contrast flecks!)
  for (let i = 0; i < 7500; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const len = 12 + rng() * 26;
    const dx = (rng() - 0.5) * 2.0;
    const light = rng() > 0.45;
    ctxC.strokeStyle = light ? 'rgba(248,244,234,0.22)' : 'rgba(168,160,144,0.16)';
    ctxC.lineWidth = 0.8 + rng() * 0.8;
    ctxC.beginPath();
    ctxC.moveTo(x, y);
    ctxC.lineTo(x + dx, y + len);
    ctxC.stroke();

    ctxB.strokeStyle = light ? 'rgba(190,190,190,0.26)' : 'rgba(74,74,74,0.26)';
    ctxB.lineWidth = 0.8 + rng() * 0.8;
    ctxB.beginPath();
    ctxB.moveTo(x, y);
    ctxB.lineTo(x + dx, y + len);
    ctxB.stroke();
  }

  return {
    map: finalizeTexture(cCol, { color: true, repeat: [2, 2] }),
    bumpMap: finalizeTexture(cBump, { color: false, repeat: [2, 2] })
  };
}

export function createSoftGlowSprite() {
  const S = 128;
  const [c, ctx] = makeCanvas(S, S);
  const grad = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.26, 'rgba(244,252,232,0.65)');
  grad.addColorStop(0.68, 'rgba(202,235,192,0.16)');
  grad.addColorStop(1, 'rgba(200,235,190,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  const tex = finalizeTexture(c, { color: true });
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
