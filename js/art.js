// Everything you see is drawn here with canvas shapes. No image files.
(function (root) {
  const W = 1280,
    H = 720,
    WALL = 236;
  const C = {
    ink: '#2b1a3d',
    paper: '#fffaf0',
    marigold: '#ffb81c',
    coral: '#ff5a4e',
    pink: '#ef2d6d',
    wall: '#22b3a6',
    wallDark: '#17907f',
    floorA: '#ffe6bd',
    floorB: '#f9d49b',
    wood: '#b8683a',
    woodDark: '#8e4a28',
    white: '#ffffff',
    leaf: '#3aa04a',
    sky: '#9fe0f5',
  };
  const FONT = '"Baloo 2", "Trebuchet MS", sans-serif';

  // Where you stand, where a put-down item sits, and the clickable box.
  const SPOTS = {
    door: { label: 'Door lock', stand: [96, 266], put: [142, 150], box: [40, 52, 118, 190] },
    bowl: { label: 'Key bowl', stand: [222, 266], put: [222, 158], box: [172, 140, 104, 100] },
    fridge: { label: 'Fridge', stand: [300, 266], put: [352, 152], box: [298, 48, 90, 192] },
    stove: { label: 'Stove', stand: [470, 266], put: [540, 152], box: [398, 110, 200, 130] },
    washer: { label: 'Washing machine', stand: [656, 266], put: [656, 146], box: [612, 138, 90, 102] },
    desk: { label: 'Desk', stand: [812, 266], put: [856, 158], box: [728, 120, 170, 120] },
    pooja: { label: 'Pooja shelf', stand: [926, 266], put: [990, 142], box: [916, 60, 90, 180] },
    wardrobe: { label: 'Wardrobe', stand: [1078, 266], put: [1078, 170], box: [1022, 44, 114, 196] },
    plant: { label: 'Tulsi pot', stand: [1146, 284], put: [1212, 188], box: [1158, 110, 88, 140] },
    table: { label: 'Dining table', stand: [250, 536], put: [330, 418], box: [170, 372, 200, 136] },
    sofa: { label: 'Sofa', stand: [620, 536], put: [700, 446], box: [520, 398, 240, 112] },
    iron: { label: 'Ironing board', stand: [906, 664], put: [836, 552], box: [796, 520, 170, 116] },
    bed: { label: 'Bed', stand: [1110, 604], put: [1140, 470], box: [996, 370, 234, 206] },
    washroom: { label: 'Washroom sink', stand: [196, 664], put: [140, 588], box: [44, 500, 122, 160] },
  };
  const SOLID = [
    [172, 424, 196, 82],
    [522, 430, 236, 78],
    [806, 596, 150, 38],
    [998, 420, 230, 152],
    [56, 606, 104, 48],
  ];

  function rr(c, x, y, w, h, r, fill) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
  }
  function oval(c, x, y, rx, ry, fill, rot = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }
  function poly(c, pts, fill) {
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  function text(c, s, x, y, size, color = C.ink, o = {}) {
    c.font = `${o.w || 800} ${size}px ${FONT}`;
    c.textAlign = o.align || 'center';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    if (o.max) {
      let z = size;
      while (c.measureText(s).width > o.max && z > 11) {
        z--;
        c.font = `${o.w || 800} ${z}px ${FONT}`;
      }
    }
    c.fillText(s, x, y + size * 0.06);
  }
  function wrap(c, s, width, size, weight = 600) {
    c.font = `${weight} ${size}px ${FONT}`;
    const out = [];
    let line = '';
    for (const word of s.split(' ')) {
      const t = line ? line + ' ' + word : word;
      if (c.measureText(t).width > width && line) {
        out.push(line);
        line = word;
      } else line = t;
    }
    out.push(line);
    return out;
  }
  // Soft contact shadow. While a piece is being baked its shadow is set aside, so it never gets an outline.
  let baking = null;
  function shadow(c, x, y, rx, ry) {
    if (baking) return void baking.push([x, y, rx, ry]);
    c.save();
    c.translate(x, y);
    c.scale(1, ry / rx);
    const g = c.createRadialGradient(0, 0, rx * 0.25, 0, 0, rx * 1.3);
    g.addColorStop(0, 'rgba(58,20,60,.5)');
    g.addColorStop(0.6, 'rgba(58,20,60,.26)');
    g.addColorStop(1, 'rgba(58,20,60,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, rx * 1.3, 0, 7);
    c.fill();
    c.restore();
  }

  // ---- ink and light ----
  // Paint a thing once, light it from the window side, ink its outline, and keep the picture.
  function canvasOf(w, h) {
    const k = document.createElement('canvas');
    k.width = Math.ceil(w);
    k.height = Math.ceil(h);
    return k;
  }
  function finish(a, w, h, k, edges, shade, out = canvasOf(a.width, a.height), mask = canvasOf(a.width, a.height)) {
    const ac = a.getContext('2d');
    if (shade) {
      ac.save();
      ac.setTransform(1, 0, 0, 1, 0, 0);
      ac.globalCompositeOperation = 'source-atop';
      const g = ac.createLinearGradient(0, 0, w * k * 0.75, h * k);
      g.addColorStop(0, 'rgba(255,240,190,.3)');
      g.addColorStop(0.42, 'rgba(255,240,190,0)');
      g.addColorStop(0.55, 'rgba(60,10,90,0)');
      g.addColorStop(1, `rgba(60,10,90,${shade})`);
      ac.fillStyle = g;
      ac.fillRect(0, 0, a.width, a.height);
      ac.restore();
    }
    const oc = out.getContext('2d'),
      mc = mask.getContext('2d');
    oc.clearRect(0, 0, out.width, out.height);
    const far = edges.reduce((t, e) => t + e[0], 0);
    let reach = far;
    for (const [size, colour] of edges.slice().reverse()) {
      mc.globalCompositeOperation = 'source-over';
      mc.clearRect(0, 0, mask.width, mask.height);
      mc.drawImage(a, 0, 0);
      mc.globalCompositeOperation = 'source-in';
      mc.fillStyle = colour;
      mc.fillRect(0, 0, mask.width, mask.height);
      for (let i = 0; i < 12; i++)
        oc.drawImage(mask, Math.cos(i * 0.5236) * reach * k, Math.sin(i * 0.5236) * reach * k);
      reach -= size;
    }
    oc.drawImage(a, 0, 0);
    return out;
  }
  const baked = {};
  function bake(key, x, y, w, h, paint, edges, shade, k = 2) {
    if (baked[key]) return baked[key];
    const pad = 6,
      a = canvasOf((w + pad * 2) * k, (h + pad * 2) * k),
      c = a.getContext('2d');
    c.scale(k, k);
    c.translate(pad - x, pad - y);
    baking = [];
    paint(c);
    const shadows = baking;
    baking = null;
    return (baked[key] = {
      pic: finish(a, w, h, k, edges, shade),
      x: x - pad,
      y: y - pad,
      w: w + pad * 2,
      h: h + pad * 2,
      shadows,
    });
  }
  function stamp(c, b) {
    for (const q of b.shadows) shadow(c, ...q);
    c.drawImage(b.pic, b.x, b.y, b.w, b.h);
  }
  const INK = [[2.6, '#2b1a3d']];

  // ---- items ----
  // Items are stickers: a cream edge, then ink, so they stand out on anything.
  function item(c, kind, x, y, s = 1, rot = 0) {
    const b = bake(
      'item ' + kind,
      -28,
      -28,
      56,
      56,
      (k) => rawItem(k, kind, 0, 0),
      [
        [2, '#fffaf0'],
        [1.5, C.ink],
      ],
      0.18,
      4,
    );
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(s, s);
    c.drawImage(b.pic, b.x, b.y, b.w, b.h);
    c.restore();
  }
  function rawItem(c, kind, x, y, s = 1, rot = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(s, s);
    if (kind === 'keys') {
      c.lineWidth = 4;
      c.strokeStyle = '#d99400';
      c.beginPath();
      c.arc(-7, -5, 7, 0, 7);
      c.stroke();
      c.strokeStyle = '#f7b516';
      c.lineCap = 'round';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(-2, 0);
      c.lineTo(12, 12);
      c.moveTo(8, 8);
      c.lineTo(12, 4);
      c.stroke();
      c.strokeStyle = '#8fa3b5';
      c.beginPath();
      c.moveTo(-7, 3);
      c.lineTo(-5, 17);
      c.moveTo(-5, 13);
      c.lineTo(0, 12);
      c.stroke();
      oval(c, -14, 2, 5, 6, C.pink);
    } else if (kind === 'wallet') {
      rr(c, -16, -11, 32, 24, 5, '#7a3b1e');
      rr(c, -16, -11, 32, 9, 4, '#99502c');
      rr(c, 5, -2, 13, 9, 4, '#5e2a13');
      oval(c, 11, 2.5, 2.4, 2.4, C.marigold);
      rr(c, -11, -15, 20, 6, 1, '#7ac28a');
    } else if (kind === 'id') {
      c.strokeStyle = '#2768d8';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(-9, -20);
      c.lineTo(0, -11);
      c.lineTo(9, -20);
      c.stroke();
      rr(c, -12, -12, 24, 30, 4, '#fff');
      rr(c, -12, -12, 24, 8, [4, 4, 0, 0], '#2768d8');
      oval(c, 0, 1, 5, 5, '#c98255');
      rr(c, -7, 6, 14, 5, 3, '#c98255');
      rr(c, -8, 13, 16, 2.5, 1, '#aab');
    } else if (kind === 'buds') {
      for (const k of [-1, 1]) {
        c.save();
        c.translate(k * 9, 0);
        c.rotate(k * 0.16);
        rr(c, -4, -8, 8, 25, 4, '#c3cddd');
        rr(c, -4, -8, 6, 25, 3, '#fff');
        oval(c, -k * 1, -8, 9, 9, '#c3cddd');
        oval(c, -k * 1.5, -9, 8.4, 8.4, '#fff');
        oval(c, -k * 6, -8, 3.6, 5, '#5b4a6b');
        rr(c, -4, 14, 8, 4, 2, '#8b9ab3');
        c.restore();
      }
    } else if (kind === 'specs') {
      c.strokeStyle = '#d3204f';
      c.lineWidth = 4;
      c.fillStyle = 'rgba(190,235,255,.85)';
      for (const dx of [-10, 10]) {
        c.beginPath();
        c.roundRect(dx - 8, -7, 16, 14, 6);
        c.fill();
        c.stroke();
      }
      c.beginPath();
      c.moveTo(-2, -2);
      c.lineTo(2, -2);
      c.moveTo(-18, -3);
      c.lineTo(-21, -8);
      c.moveTo(18, -3);
      c.lineTo(21, -8);
      c.stroke();
    }
    c.restore();
  }

  // ---- the flat ----
  function backdrop(c) {
    const g = c.createLinearGradient(0, 0, 0, WALL);
    g.addColorStop(0, '#118a86');
    g.addColorStop(0.35, '#1fb0a5');
    g.addColorStop(1, '#2cc0b0');
    c.fillStyle = g;
    c.fillRect(0, 0, W, WALL);
    // block-print wallpaper
    for (let q = 0; q < 34; q++)
      for (let r = 0; r < 5; r++) {
        const x = 14 + q * 39 + (r % 2) * 19,
          y = 18 + r * 38;
        for (let i = 0; i < 4; i++)
          oval(c, x + Math.cos(i * 1.571) * 5, y + Math.sin(i * 1.571) * 5, 3.4, 3.4, 'rgba(255,240,190,.13)');
        oval(c, x, y, 2, 2, 'rgba(255,200,80,.3)');
      }
    // panelling
    c.fillStyle = '#0e6f68';
    c.fillRect(0, 184, W, 52);
    for (let q = 0; q < 23; q++) {
      rr(c, 6 + q * 56, 194, 46, 32, 4, '#0b5d59');
      rr(c, 8 + q * 56, 196, 44, 30, 4, '#138078');
    }
    c.fillStyle = '#ffcf5a';
    c.fillRect(0, 181, W, 4);
    c.fillStyle = C.ink;
    c.fillRect(0, 185, W, 2);
    // floor tiles running away from you
    const depth = H - WALL,
      rows = 9,
      edge = (i) => WALL + depth * ((i / rows) ** 1.28 * 0.86 + (i / rows) * 0.14),
      across = (i, y) => W / 2 + i * 66 * (0.8 + (0.36 * (y - WALL)) / depth);
    c.fillStyle = '#efcf9f';
    c.fillRect(0, WALL, W, depth);
    for (let i = 0; i < rows; i++) {
      const a = edge(i),
        b = edge(i + 1);
      for (let q = -13; q < 13; q++) {
        const dark = (i + q) & 1,
          tone = Math.abs(Math.sin(i * 12.9 + q * 78.2)) * 0.07;
        poly(
          c,
          [
            [across(q, a), a],
            [across(q + 1, a), a],
            [across(q + 1, b), b],
            [across(q, b), b],
          ],
          dark ? '#dca873' : '#f3d9ae',
        );
        poly(
          c,
          [
            [across(q, a), a],
            [across(q + 1, a), a],
            [across(q + 1, b), b],
            [across(q, b), b],
          ],
          `rgba(120,50,30,${tone})`,
        );
        if (dark) {
          const y = (a + b) / 2,
            x = across(q + 0.5, y),
            u = (b - a) * 0.26;
          poly(
            c,
            [
              [x, y - u],
              [x + u * 1.3, y],
              [x, y + u],
              [x - u * 1.3, y],
            ],
            '#c98a55',
          );
          oval(c, x, y, u * 0.34, u * 0.26, '#f3d9ae');
        }
      }
    }
    c.strokeStyle = 'rgba(110,50,30,.2)';
    c.lineWidth = 1.5;
    c.beginPath();
    for (let i = 1; i < rows; i++) {
      c.moveTo(0, edge(i));
      c.lineTo(W, edge(i));
    }
    for (let q = -13; q <= 13; q++) {
      c.moveTo(across(q, WALL), WALL);
      c.lineTo(across(q, H), H);
    }
    c.stroke();
    const f = c.createLinearGradient(0, WALL, 0, WALL + 90);
    f.addColorStop(0, 'rgba(70,20,60,.5)');
    f.addColorStop(0.35, 'rgba(70,20,60,.16)');
    f.addColorStop(1, 'rgba(70,20,60,0)');
    c.fillStyle = f;
    c.fillRect(0, WALL, W, 90);
    // washroom corner
    rr(c, 20, 552, 214, 150, 6, '#8ed8e8');
    c.fillStyle = '#b9ecf5';
    for (let r = 0; r < 5; r++)
      for (let q = 0; q < 7; q++) if ((r + q) % 2) c.fillRect(24 + q * 30, 556 + r * 29, 28, 27);
    const flat = (key, x, y, w, h, paint) => stamp(c, bake(key, x, y, w, h, paint, INK, 0.2));
    flat('rug', 480, 432, 320, 180, (c) => {
      rr(c, 488, 440, 304, 166, 18, '#a81745');
      rr(c, 497, 449, 286, 148, 12, '#ffb81c');
      rr(c, 502, 454, 276, 138, 10, '#d92c5f');
      rr(c, 524, 474, 232, 98, 8, '#f2557f');
      for (let i = 0; i < 11; i++) {
        oval(c, 517 + i * 24.6, 583, 5, 5, C.marigold);
        oval(c, 517 + i * 24.6, 583, 2, 2, '#fff');
      }
      for (let i = 0; i < 12; i++) rr(c, 494 + i * 26, 600, 4, 10, 2, '#ffcf5a');
    });
    flat('mat', 56, 248, 82, 36, (c) => {
      rr(c, 60, 252, 74, 28, 6, '#7b4bb3');
      rr(c, 66, 257, 62, 18, 4, '#9a69d1');
      text(c, 'namaste', 97, 266, 12, '#ffe27a');
    });
    flat('fittings', 20, 14, 1250, 228, fittings);
  }

  // Doors, windows and frames: painted together, inked together.
  function fittings(c) {
    // front door
    rr(c, 34, 46, 130, 192, 6, '#7c3d20');
    rr(c, 44, 56, 110, 182, 4, '#d2452f');
    rr(c, 56, 70, 38, 66, 4, '#b5341f');
    rr(c, 104, 70, 38, 66, 4, '#b5341f');
    rr(c, 56, 150, 38, 74, 4, '#b5341f');
    rr(c, 104, 160, 38, 64, 4, '#b5341f');
    oval(c, 142, 148, 6, 6, C.marigold);
    for (let i = 0; i < 13; i++) {
      const x = 32 + i * 11,
        y = 44 + Math.sin((i / 12) * Math.PI * 3) ** 2 * 9;
      oval(c, x, y, 7, 7, i % 2 ? '#ff8a00' : C.marigold);
      if (i % 3 === 0)
        poly(
          c,
          [
            [x - 5, y + 4],
            [x + 5, y + 4],
            [x, y + 20],
          ],
          C.leaf,
        );
    }
    // kitchen wall
    c.fillStyle = '#fff3dc';
    c.fillRect(392, 92, 214, 58);
    for (let q = 0; q < 9; q++)
      for (let r = 0; r < 2; r++)
        if ((q + r) % 2) {
          c.fillStyle = '#f7c6a0';
          c.fillRect(392 + q * 24, 92 + r * 29, q === 8 ? 22 : 24, 29);
        }
    rr(c, 398, 30, 202, 58, 5, '#ffcf5a');
    rr(c, 404, 36, 92, 46, 3, '#ffdf8f');
    rr(c, 502, 36, 92, 46, 3, '#ffdf8f');
    oval(c, 488, 59, 3, 3, C.woodDark);
    oval(c, 510, 59, 3, 3, C.woodDark);
    // window with Charminar
    rr(c, 722, 24, 182, 132, 8, '#fff');
    c.save();
    rr(c, 731, 33, 164, 114, 3);
    c.clip();
    const s = c.createLinearGradient(0, 33, 0, 147);
    s.addColorStop(0, '#7fd3f2');
    s.addColorStop(1, '#ffe9b8');
    c.fillStyle = s;
    c.fillRect(731, 33, 164, 114);
    oval(c, 756, 58, 13, 13, '#fff4b0');
    oval(c, 872, 54, 18, 6, '#ffffffcc');
    oval(c, 858, 58, 14, 5, '#ffffffcc');
    c.fillStyle = '#c9b7a0';
    [
      [731, 118, 26],
      [752, 126, 20],
      [866, 112, 30],
    ].forEach(([x, y, w]) => c.fillRect(x, y, w, 40));
    const st = '#d08b4f',
      sd = '#a9652f';
    c.fillStyle = st;
    c.fillRect(790, 96, 52, 51);
    c.fillStyle = sd;
    c.fillRect(830, 96, 12, 51);
    c.fillStyle = st;
    c.fillRect(794, 84, 44, 12);
    c.fillStyle = '#7d4319';
    c.beginPath();
    c.arc(816, 124, 13, Math.PI, 0);
    c.fillRect(803, 124, 26, 24);
    c.fill();
    for (const x of [785, 839]) {
      c.fillStyle = st;
      c.fillRect(x, 58, 8, 90);
      c.fillStyle = sd;
      c.fillRect(x + 5, 58, 3, 90);
      c.fillRect(x - 2, 76, 12, 3);
      c.fillRect(x - 2, 96, 12, 3);
      oval(c, x + 4, 57, 6, 7, st);
      c.fillRect(x + 3, 44, 2, 8);
    }
    c.restore();
    c.fillStyle = '#fff';
    c.fillRect(811, 33, 5, 114);
    rr(c, 706, 16, 214, 8, 4, C.woodDark);
    // calendar and clock
    rr(c, 628, 52, 58, 72, 3, '#fff');
    rr(c, 628, 52, 58, 20, 3, C.pink);
    c.fillStyle = '#c9c2d2';
    for (let r = 0; r < 4; r++) for (let q = 0; q < 5; q++) c.fillRect(635 + q * 10, 80 + r * 10, 6, 5);
    oval(c, 638 + 20, 103, 6, 5, '#ff5a4e88');
    // balcony
    rr(c, 1146, 26, 116, 212, 6, '#fff');
    const b = c.createLinearGradient(0, 30, 0, 230);
    b.addColorStop(0, '#8adaf5');
    b.addColorStop(1, '#fff2c9');
    rr(c, 1154, 34, 100, 204, 3, b);
    c.fillStyle = '#e8a977';
    c.fillRect(1154, 120, 38, 120);
    c.fillStyle = '#c4b0dd';
    c.fillRect(1200, 96, 54, 140);
    c.fillStyle = '#fff8';
    for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) c.fillRect(1206 + q * 16, 104 + r * 22, 9, 12);
    c.fillStyle = '#5b3a7d';
    c.fillRect(1154, 186, 100, 5);
    for (let q = 0; q < 8; q++) c.fillRect(1158 + q * 13, 186, 3, 50);
    c.fillStyle = '#fff';
    c.fillRect(1200, 34, 7, 204);
    // photo
    rr(c, 180, 56, 84, 60, 4, C.woodDark);
    rr(c, 186, 62, 72, 48, 2, '#ffe3a3');
    oval(c, 208, 82, 8, 9, '#b9744a');
    oval(c, 208, 77, 9, 7, '#30203a');
    rr(c, 196, 92, 24, 18, 6, '#8d3fae');
    oval(c, 236, 85, 8, 9, '#c98255');
    oval(c, 236, 79, 9, 6, '#30203a');
    rr(c, 224, 95, 24, 15, 6, C.pink);
  }

  // Each piece: base line for depth sorting, and a painter.
  const FURNITURE = [
    {
      y: 238,
      d(c) {
        // shoe rack
        shadow(c, 224, 238, 60, 9);
        rr(c, 172, 172, 104, 66, 5, C.wood);
        rr(c, 172, 172, 104, 12, 5, '#d98a55');
        c.fillStyle = '#6b3319';
        c.fillRect(180, 190, 88, 18);
        c.fillRect(180, 213, 88, 18);
        rr(c, 186, 197, 24, 11, 5, C.pink);
        rr(c, 214, 197, 24, 11, 5, C.pink);
        rr(c, 192, 220, 26, 11, 5, '#2768d8');
        rr(c, 224, 220, 26, 11, 5, '#fff');
      },
    },
    {
      y: 239,
      d(c, st) {
        // key bowl
        const on = st.bowlOn;
        c.fillStyle = on ? '#1f5fd0' : '#7f93b8';
        c.beginPath();
        c.moveTo(192, 156);
        c.bezierCurveTo(196, 182, 248, 182, 252, 156);
        c.fill();
        oval(c, 222, 156, 30, 8, on ? '#4b8cf5' : '#a6b5d0');
        oval(c, 222, 157, 24, 5, on ? '#143f91' : '#6b7ea3');
        if (on) for (let i = 0; i < 5; i++) oval(c, 203 + i * 9.5, 169, 2.6, 2.6, '#fff');
      },
    },
    {
      y: 238,
      d(c, st) {
        // fridge
        shadow(c, 344, 240, 50, 8);
        rr(c, 298, 50, 90, 190, 9, '#f3f6fb');
        rr(c, 366, 50, 22, 190, 9, '#cfd8e6');
        c.fillStyle = '#b4c0d2';
        c.fillRect(298, 108, 90, 3);
        rr(c, 308, 74, 6, 26, 3, '#7e8da3');
        rr(c, 308, 120, 6, 44, 3, '#7e8da3');
        rr(c, 330, 66, 22, 18, 2, C.marigold);
        oval(c, 362, 90, 6, 6, C.coral);
        rr(c, 326, 178, 30, 34, 2, '#fff');
        c.fillStyle = '#9ab';
        for (let i = 0; i < 4; i++) c.fillRect(331, 186 + i * 6, 20 - (i % 2) * 6, 2);
        if (st.placed.some((p) => p.spot === 'fridge') || (st.alerts && st.alerts.some((a) => a.spot === 'fridge'))) {
          // left open
          rr(c, 306, 114, 78, 120, 4, '#fff6cf');
          c.fillStyle = '#c9d6e6';
          c.fillRect(306, 170, 78, 4);
          c.fillRect(306, 204, 78, 4);
          rr(c, 314, 184, 22, 20, 3, '#fff');
          rr(c, 314, 184, 22, 6, 3, '#2768d8');
          rr(c, 344, 180, 12, 24, 3, '#7ac28a');
          oval(c, 366, 198, 7, 7, C.coral);
          oval(c, 326, 224, 10, 8, '#ff8f3f');
          oval(c, 350, 224, 10, 8, '#ff8f3f');
          poly(
            c,
            [
              [298, 112],
              [306, 114],
              [306, 234],
              [276, 246],
              [276, 118],
            ],
            '#dfe6f0',
          );
          rr(c, 280, 130, 5, 40, 2, '#7e8da3');
        }
      },
    },
    {
      y: 238,
      d(c, st) {
        // counter and stove
        shadow(c, 500, 240, 108, 8);
        rr(c, 398, 160, 204, 78, 4, '#ff7d5c');
        c.fillStyle = '#e65a3d';
        c.fillRect(498, 172, 4, 62);
        c.fillRect(398, 226, 204, 12);
        oval(c, 488, 200, 4, 4, '#fff');
        oval(c, 512, 200, 4, 4, '#fff');
        rr(c, 392, 150, 216, 14, 4, '#5b4a6b');
        rr(c, 392, 150, 216, 5, 3, '#8b7a9c');
        rr(c, 414, 142, 90, 10, 3, '#3b2c49');
        for (const x of [436, 480]) oval(c, x, 142, 14, 3, '#ff9d2e');
        rr(c, 418, 114, 36, 26, 5, '#c8d0dc');
        rr(c, 442, 114, 12, 26, 5, '#9aa7b8');
        rr(c, 452, 120, 20, 5, 2, '#4a3a58');
        oval(c, 436, 114, 18, 5, '#fffdf5');
        const hot = st.alerts && st.alerts.some((a) => a.spot === 'stove');
        if (hot)
          for (let i = 0; i < 4; i++) {
            const p = (st.t * 1.6 + i / 4) % 1;
            oval(c, 426 + i * 7, 112 - p * 12, 7 - p * 4, 6 - p * 3, '#fff');
          }
        rr(c, 572, 118, 22, 32, 4, '#7ac28a');
        rr(c, 572, 118, 22, 8, 3, C.woodDark);
      },
    },
    {
      y: 238,
      d(c, st) {
        // washing machine
        shadow(c, 658, 240, 50, 8);
        rr(c, 612, 150, 90, 90, 8, '#fff');
        rr(c, 684, 150, 18, 90, 8, '#d9deea');
        rr(c, 612, 150, 90, 15, 6, '#c3cddd');
        oval(c, 654, 202, 29, 29, '#8b9ab3');
        oval(c, 654, 202, 22, 22, '#4db7e8');
        c.save();
        c.beginPath();
        c.arc(654, 202, 22, 0, 7);
        c.clip();
        const a = st.t * 2;
        oval(c, 654 + Math.cos(a) * 9, 206 + Math.sin(a) * 9, 11, 7, C.pink, a);
        oval(c, 654 - Math.cos(a) * 9, 206 - Math.sin(a) * 9, 10, 6, C.marigold, a);
        c.restore();
        oval(c, 688, 157, 4, 4, C.coral);
      },
    },
    {
      y: 238,
      d(c) {
        // desk
        shadow(c, 814, 240, 88, 8);
        rr(c, 736, 176, 12, 64, 2, C.woodDark);
        rr(c, 880, 176, 12, 64, 2, C.woodDark);
        rr(c, 828, 176, 56, 40, 3, C.wood);
        oval(c, 856, 196, 3, 3, C.marigold);
        rr(c, 728, 166, 170, 13, 4, '#d98a55');
        rr(c, 752, 128, 60, 38, 4, '#3b2c49');
        rr(c, 756, 132, 52, 30, 2, '#8fd9ff');
        rr(c, 746, 163, 72, 5, 2, '#6d5d7d');
        rr(c, 832, 136, 5, 30, 2, C.pink);
        rr(c, 838, 140, 5, 26, 2, C.marigold);
      },
    },
    {
      y: 238,
      d(c, st) {
        // pooja shelf
        shadow(c, 962, 240, 50, 8);
        rr(c, 918, 158, 88, 80, 4, '#a5562c');
        rr(c, 928, 172, 32, 58, 3, '#8a4320');
        rr(c, 964, 172, 32, 58, 3, '#8a4320');
        rr(c, 912, 152, 100, 10, 3, '#d98a55');
        poly(
          c,
          [
            [920, 88],
            [1004, 88],
            [962, 56],
          ],
          '#ffcf5a',
        );
        rr(c, 924, 88, 8, 64, 2, '#ffb81c');
        rr(c, 992, 88, 8, 64, 2, '#ffb81c');
        c.fillStyle = '#c23a24';
        c.fillRect(932, 88, 60, 64);
        for (let i = 0; i < 7; i++)
          oval(c, 936 + i * 9, 94 + Math.sin((i / 6) * Math.PI) * 9, 4.5, 4.5, i % 2 ? '#ff8a00' : C.marigold);
        oval(c, 962, 147, 14, 5, '#d99400');
        const out = st.alerts && st.alerts.some((a) => a.spot === 'pooja');
        if (!out) {
          const f = Math.sin(st.t * 9) * 1.5;
          oval(c, 962, 128, 20, 20, 'rgba(255,220,120,.35)');
          oval(c, 962, 134, 5, 9 + f, '#ffd84a');
          oval(c, 962, 137, 2.6, 5, '#ff7a1a');
        }
      },
    },
    {
      y: 238,
      d(c) {
        // wardrobe
        shadow(c, 1080, 240, 64, 8);
        rr(c, 1022, 42, 114, 198, 5, '#7b4bb3');
        rr(c, 1120, 42, 16, 198, 5, '#5d3591');
        rr(c, 1030, 52, 43, 176, 4, '#9a69d1');
        rr(c, 1077, 52, 41, 176, 4, '#9a69d1');
        oval(c, 1068, 146, 3.5, 5, C.marigold);
        oval(c, 1083, 146, 3.5, 5, C.marigold);
        poly(
          c,
          [
            [1077, 200],
            [1094, 194],
            [1098, 226],
            [1080, 230],
          ],
          '#ffb81c',
        );
        rr(c, 1040, 24, 58, 20, 3, '#d98a55');
      },
    },
    {
      y: 250,
      d(c) {
        // tulsi
        shadow(c, 1202, 250, 40, 8);
        poly(
          c,
          [
            [1168, 206],
            [1236, 206],
            [1226, 250],
            [1178, 250],
          ],
          '#d8592f',
        );
        poly(
          c,
          [
            [1216, 206],
            [1236, 206],
            [1226, 250],
            [1212, 250],
          ],
          '#b0421c',
        );
        rr(c, 1162, 196, 80, 13, 4, '#ef7a4d');
        c.fillStyle = '#fff';
        for (let i = 0; i < 5; i++) oval(c, 1180 + i * 11, 228, 3, 3, '#fff');
        c.strokeStyle = '#2d7a3a';
        c.lineWidth = 4;
        c.beginPath();
        for (const x of [-18, 0, 18]) {
          c.moveTo(1202, 198);
          c.quadraticCurveTo(1202 + x * 0.4, 170, 1202 + x, 144);
        }
        c.stroke();
        [
          [-26, 158],
          [-18, 140],
          [-10, 164],
          [-3, 136],
          [4, 154],
          [12, 168],
          [18, 138],
          [27, 156],
          [-24, 176],
          [25, 178],
          [0, 178],
        ].forEach(([x, y], i) => oval(c, 1202 + x, y, 11, 7, i % 3 ? '#3fae52' : '#2f8c40', i));
      },
    },
    {
      y: 500,
      d(c) {
        // dining table
        shadow(c, 272, 506, 108, 12);
        for (const x of [182, 346]) rr(c, x, 440, 14, 64, 3, C.woodDark);
        rr(c, 226, 470, 12, 30, 3, '#6b3319');
        rr(c, 302, 470, 12, 30, 3, '#6b3319');
        rr(c, 170, 402, 202, 56, 12, '#a5562c');
        rr(c, 170, 394, 202, 54, 12, '#e09a63');
        rr(c, 232, 397, 74, 48, 3, '#fff3dc');
        c.fillStyle = C.pink;
        c.fillRect(232, 401, 74, 3);
        c.fillRect(232, 438, 74, 3);
        rr(c, 186, 376, 52, 34, 4, '#3b2c49');
        rr(c, 190, 380, 44, 26, 2, '#8fd9ff');
        rr(c, 182, 408, 60, 8, 3, '#6d5d7d');
        oval(c, 262, 420, 17, 8, '#fff');
        oval(c, 262, 419, 12, 5, '#ffcf5a');
        c.save();
        c.translate(330, 420);
        c.rotate(-0.12);
        rr(c, -26, -15, 54, 30, 2, '#eee9dd');
        c.fillStyle = '#b5aebd';
        c.fillRect(-20, -10, 40, 4);
        for (let i = 0; i < 3; i++) (c.fillRect(-20, -2 + i * 5, 18, 2), c.fillRect(2, -2 + i * 5, 18, 2));
        c.restore();
      },
    },
    {
      y: 502,
      d(c) {
        // sofa
        shadow(c, 642, 508, 126, 11);
        rr(c, 532, 398, 218, 76, 18, '#1b56c4');
        rr(c, 526, 450, 230, 50, 12, '#2f74ea');
        rr(c, 556, 442, 84, 30, 10, '#4b8cf5');
        rr(c, 644, 442, 84, 30, 10, '#4b8cf5');
        rr(c, 516, 428, 40, 76, 15, '#2768d8');
        rr(c, 728, 428, 38, 76, 15, '#1b56c4');
        c.save();
        c.translate(578, 432);
        c.rotate(-0.2);
        rr(c, -20, -18, 40, 36, 8, C.marigold);
        rr(c, -6, -18, 6, 36, 2, C.pink);
        c.restore();
      },
    },
    {
      y: 628,
      d(c) {
        // ironing board
        shadow(c, 882, 634, 78, 9);
        c.strokeStyle = '#6d5d7d';
        c.lineWidth = 7;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(836, 574);
        c.lineTo(926, 630);
        c.moveTo(926, 574);
        c.lineTo(836, 630);
        c.stroke();
        c.beginPath();
        c.roundRect(800, 558, 160, 20, [30, 6, 6, 30]);
        c.fillStyle = '#12857a';
        c.fill();
        c.beginPath();
        c.roundRect(800, 552, 160, 18, [30, 6, 6, 30]);
        c.fillStyle = '#7fe0d4';
        c.fill();
        poly(
          c,
          [
            [894, 556],
            [946, 556],
            [946, 538],
            [914, 536],
          ],
          C.coral,
        );
        c.strokeStyle = C.ink;
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(916, 536);
        c.quadraticCurveTo(928, 518, 944, 536);
        c.stroke();
        poly(
          c,
          [
            [834, 562],
            [890, 562],
            [878, 600],
            [840, 596],
          ],
          '#fff',
        );
      },
    },
    {
      y: 566,
      d(c) {
        // bed
        shadow(c, 1114, 572, 122, 11);
        rr(c, 998, 372, 232, 60, 12, '#8e4a28');
        rr(c, 1006, 380, 216, 48, 8, '#b8683a');
        rr(c, 998, 418, 232, 150, 10, '#8e4a28');
        rr(c, 1004, 412, 220, 142, 12, '#fff8ec');
        rr(c, 1016, 414, 92, 38, 13, '#fff');
        rr(c, 1120, 414, 92, 38, 13, '#fff');
        rr(c, 1016, 440, 92, 12, 6, '#e6dfee');
        rr(c, 1120, 440, 92, 12, 6, '#e6dfee');
        c.beginPath();
        c.moveTo(1004, 482);
        c.bezierCurveTo(1050, 458, 1090, 498, 1140, 474);
        c.bezierCurveTo(1180, 458, 1200, 482, 1224, 472);
        c.lineTo(1224, 558);
        c.lineTo(1004, 558);
        c.fillStyle = C.pink;
        c.fill();
        c.fillStyle = '#ff7fa8';
        for (let i = 0; i < 5; i++) {
          oval(c, 1028 + i * 43, 512 + (i % 2) * 20, 8, 8, '#ff9dbc');
          oval(c, 1028 + i * 43, 512 + (i % 2) * 20, 3.5, 3.5, C.marigold);
        }
        c.fillStyle = '#c11c53';
        c.fillRect(1004, 546, 220, 12);
      },
    },
    {
      y: 652,
      d(c, st) {
        // washroom sink
        shadow(c, 106, 654, 40, 8);
        rr(c, 62, 496, 88, 72, 10, '#d98a55');
        rr(c, 69, 503, 74, 58, 6, '#bfeefb');
        poly(
          c,
          [
            [84, 503],
            [104, 503],
            [84, 561],
            [69, 561],
            [69, 548],
          ],
          '#e4f9ff',
        );
        rr(c, 92, 606, 30, 48, 5, '#dfe7f1');
        c.beginPath();
        c.moveTo(48, 592);
        c.bezierCurveTo(54, 630, 160, 630, 166, 592);
        c.fillStyle = '#eef3f9';
        c.fill();
        oval(c, 107, 592, 59, 13, '#fff');
        oval(c, 100, 592, 40, 8, '#b9d8e6');
        rr(c, 96, 566, 9, 24, 4, '#8b9ab3');
        rr(c, 96, 566, 9, 7, 3, '#8b9ab3');
        rr(c, 88, 562, 25, 7, 3, '#aab7cb');
        if (st.alerts && st.alerts.some((a) => a.spot === 'washroom')) {
          rr(c, 98, 588, 6, 8, 2, '#4db7e8');
          for (let i = 0; i < 4; i++) {
            const p = (st.t * 1.8 + i / 4) % 1;
            oval(c, 101 + (i - 1.5) * 16 * p, 590 - Math.sin(p * 3.1) * 14, 3, 4, '#4db7e8');
          }
        }
      },
    },
  ];

  // ---- you ----
  function person(c, p, st) {
    const { x, y } = p,
      step = p.moving ? Math.sin(p.walk * 13) : 0,
      bob = p.moving ? Math.abs(Math.cos(p.walk * 13)) * 5 : Math.sin(st.t * 3) * 1.2;
    const side = p.dir === 'left' ? -1 : p.dir === 'right' ? 1 : 0,
      back = p.dir === 'up';
    c.save();
    c.translate(x, y);
    c.scale(1.22, 1.22);
    shadow(c, 0, 2, 26, 8);
    // legs in checked pyjamas
    for (const s of [-1, 1]) {
      const l = side ? step * s * 11 : 0,
        lift = side ? 0 : Math.max(0, step * s) * 8;
      rr(c, s * 8 - 7 + l, -30 - lift, 14, 26, 5, s < 0 ? '#3d63c9' : '#4b76e0');
      rr(c, s * 8 - 8 + l + side * 3, -8 - lift, 17, 9, 5, '#fff');
    }
    c.translate(0, -bob);
    // body
    rr(c, -21, -66, 42, 42, 14, C.marigold);
    c.save();
    rr(c, -21, -66, 42, 42, 14);
    c.clip();
    c.fillStyle = '#ea9a00';
    c.fillRect(side < 0 ? -21 : 11, -66, 10, 42);
    c.fillStyle = '#fff';
    c.fillRect(-21, -44, 42, 6);
    c.restore();
    const hold = p.carry.length;
    const arm = (s) => {
      c.strokeStyle = '#b9744a';
      c.lineWidth = 10;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(s * 19, -56);
      if (p.busy) c.quadraticCurveTo(s * 32, -56, s * 22, -74 + Math.sin(st.t * 22 + s) * 4);
      else if (hold) c.quadraticCurveTo(s * 30, -40, s * 12, -36);
      else c.quadraticCurveTo(s * 28, -44, s * 23 + step * s * 6, -30);
      c.stroke();
    };
    const things = () =>
      p.carry.forEach((k, i) =>
        item(c, k, (i - (hold - 1) / 2) * 24 + side * 8, -40 - (i % 2) * 5, 0.9, (i - 1) * 0.12),
      );
    if (back) {
      things();
    }
    arm(-1);
    arm(1);
    // head
    c.translate(side * 3, 0);
    oval(c, 0, -88, 26, 25, '#c98255');
    if (back) {
      oval(c, 0, -92, 28, 26, '#30203a');
      oval(c, 0, -120, 11, 10, '#30203a');
    } else {
      c.save();
      c.beginPath();
      c.ellipse(0, -88, 26.5, 25.5, 0, 0, 7);
      c.clip();
      oval(c, side * -7, -108, 32, 19, '#30203a');
      if (side) oval(c, -side * 27, -92, 14, 26, '#30203a');
      c.restore();
      oval(c, side * -4, -118, 11, 10, '#30203a');
      rr(c, side * -4 - 8, -112, 16, 5, 2, C.pink);
      const blink = st.t % 3.4 < 0.12,
        ex = side * 8;
      for (const s of [-1, 1]) {
        if (side && s === -side) continue;
        blink ? rr(c, ex + s * 9 - 4, -86, 8, 2.5, 1, C.ink) : oval(c, ex + s * 9, -85, 3.6, 4.8, C.ink);
      }
      if (side) blink ? 0 : oval(c, side * 4, -85, 3.4, 4.6, C.ink);
      oval(c, ex - 15, -77, 5, 3, '#ef8f7a88');
      oval(c, ex + 15, -77, 5, 3, '#ef8f7a88');
      c.strokeStyle = C.ink;
      c.lineWidth = 2.6;
      c.beginPath();
      if (p.mood === 'panic') {
        oval(c, ex, -72, 5, 6, C.ink);
      } else if (p.mood === 'happy') {
        c.arc(ex, -77, 7, 0.2, Math.PI - 0.2);
        c.stroke();
      } else {
        c.moveTo(ex - 4, -73);
        c.lineTo(ex + 4, -73);
        c.stroke();
      }
      if (p.mood === 'panic')
        for (let i = 0; i < 2; i++) {
          const q = (st.t * 1.4 + i * 0.5) % 1;
          oval(c, (i ? 1 : -1) * (30 + q * 9), -104 + q * 14, 3.4 * (1 - q) + 1, 5 * (1 - q) + 1, '#57c3f2');
        }
    }
    if (p.specs) item(c, 'specs', side * 6, back ? -112 : -106, 1.15, back ? Math.PI : -0.06);
    c.translate(-side * 3, 0);
    if (!back) things();
    c.restore();
  }

  // The box each piece of furniture is painted in, in the same order as FURNITURE.
  const FRAMES = [
    [168, 165, 112, 80],
    [165, 130, 114, 60],
    [270, 44, 124, 204],
    [388, 108, 226, 136],
    [606, 144, 102, 100],
    [722, 122, 182, 122],
    [906, 50, 112, 194],
    [1016, 18, 126, 226],
    [1156, 126, 94, 130],
    [164, 370, 214, 142],
    [510, 392, 262, 118],
    [792, 510, 176, 128],
    [990, 366, 248, 212],
    [42, 490, 130, 170],
  ];
  function furniture(c, i, st) {
    const has = (spot) => (st.alerts || []).filter((a) => a.spot === spot),
      open = i === 2 && (st.placed.some((p) => p.spot === 'fridge') || has('fridge').length > 0),
      dark = i === 6 && has('pooja').length > 0,
      on = i === 1 && !!st.bowlOn;
    if (on) {
      c.save();
      c.globalAlpha = 0.55 + Math.sin(st.t * 3) * 0.2;
      glow(c, 222, 156, 64, 'rgba(255,240,140,.9)');
      c.restore();
    }
    stamp(
      c,
      bake(
        `piece ${i}${open}${dark}${on}`,
        ...FRAMES[i],
        (k) =>
          FURNITURE[i].d(k, {
            t: 0.4,
            bowlOn: on,
            placed: open ? [{ spot: 'fridge' }] : [],
            alerts: dark ? [{ spot: 'pooja' }] : [],
          }),
        INK,
        0.3,
      ),
    );
  }
  function glow(c, x, y, size, colour) {
    const g = c.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, colour);
    g.addColorStop(1, 'rgba(255,220,120,0)');
    c.fillStyle = g;
    c.fillRect(x - size, y - size, size * 2, size * 2);
  }
  // The parts that move: drum, flame, steam, running tap.
  function moving(c, st) {
    const has = (spot) => (st.alerts || []).some((a) => a.spot === spot);
    c.save();
    c.beginPath();
    c.arc(654, 202, 22, 0, 7);
    c.clip();
    oval(c, 654, 202, 22, 22, '#4db7e8');
    const a = st.t * 2;
    oval(c, 654 + Math.cos(a) * 9, 206 + Math.sin(a) * 9, 11, 7, C.pink, a);
    oval(c, 654 - Math.cos(a) * 9, 206 - Math.sin(a) * 9, 10, 6, C.marigold, a);
    oval(c, 646, 192, 7, 4, 'rgba(255,255,255,.5)', -0.6);
    c.restore();
    if (!has('pooja')) {
      const f = Math.sin(st.t * 9) * 1.5 + Math.sin(st.t * 23);
      glow(c, 962, 132, 62 + f * 3, 'rgba(255,200,80,.6)');
      oval(c, 962, 133 - f * 0.3, 5, 10 + f, '#ffd84a');
      oval(c, 962, 137, 2.6, 5, '#ff7a1a');
    }
    const boil = has('stove');
    for (let i = 0; i < (boil ? 9 : 4); i++) {
      const q = (st.t * (boil ? 0.9 : 0.4) + i * 0.27) % 1;
      oval(
        c,
        434 + Math.sin(q * 7 + i * 2) * (5 + q * 8),
        108 - q * (boil ? 62 : 44),
        5 + q * 11,
        4 + q * 9,
        `rgba(255,255,255,${(boil ? 0.8 : 0.34) * (1 - q)})`,
      );
    }
    if (boil)
      for (let i = 0; i < 6; i++) oval(c, 420 + i * 6.5, 113 + Math.sin(st.t * 14 + i * 2) * 2.5, 6, 6, '#fffdf5');
    if (has('washroom')) {
      rr(c, 98, 588, 6, 8, 2, '#4db7e8');
      for (let i = 0; i < 7; i++) {
        const p = (st.t * 1.8 + i / 7) % 1;
        oval(c, 101 + (i - 3) * 13 * p, 590 - Math.sin(p * 3.1) * 20, 3, 4, '#4db7e8');
      }
    }
  }
  function curtains(c, t) {
    const sway = Math.sin(t * 1.1) * 7,
      cloth = (x, dir) => {
        c.beginPath();
        c.moveTo(x, 22);
        c.lineTo(x + 40 * dir, 22);
        c.bezierCurveTo(x + 36 * dir, 70, x + (18 * dir + sway * 0.5), 100, x + 14 * dir + sway, 156);
        c.lineTo(x - 7 * dir + sway * 0.6, 156);
        c.bezierCurveTo(x - 5 * dir, 110, x, 70, x, 22);
        const g = c.createLinearGradient(x, 0, x + 40 * dir, 0);
        g.addColorStop(0, '#e8641c');
        g.addColorStop(0.5, '#ffa84f');
        g.addColorStop(1, '#f07a2a');
        c.fillStyle = g;
        c.strokeStyle = C.ink;
        c.lineWidth = 3;
        c.lineJoin = 'round';
        c.fill();
        c.stroke();
        c.fillStyle = C.marigold;
        for (let i = 0; i < 4; i++) oval(c, x + 6 * dir + sway * (0.25 + i * 0.2), 50 + i * 27, 3, 3, '#ffe27a');
      };
    cloth(714, 1);
    cloth(912, -1);
    rr(c, 700, 13, 226, 11, 5, C.ink);
    rr(c, 703, 15, 220, 6, 3, '#d98a55');
  }

  // A flat that gets messier as the morning goes on. st.mess counts finished chores.
  const MESS = [
    [430, 345, 'shirt', C.pink],
    [905, 470, 'paper'],
    [420, 610, 'slipper', '#2768d8'],
    [690, 340, 'sock', C.marigold],
    [950, 335, 'shirt', '#7b4bb3'],
    [330, 655, 'paper'],
    [700, 665, 'slipper', C.pink],
    [1180, 330, 'sock', C.coral],
  ];
  function clutter(c, n) {
    MESS.slice(0, n).forEach(([x, y, kind, col], i) => {
      const b = bake(
        'mess ' + i,
        -34,
        -24,
        68,
        48,
        (k) => {
          shadow(k, 0, 8, 26, 8);
          k.rotate((i % 3) * 0.3 - 0.3);
          if (kind === 'shirt') {
            poly(
              k,
              [
                [-14, -14],
                [-28, -4],
                [-22, 6],
                [-14, 1],
                [-16, 16],
                [15, 15],
                [13, 0],
                [23, 5],
                [28, -6],
                [13, -14],
                [5, -9],
                [-6, -9],
              ],
              col,
            );
            rr(k, -9, 4, 18, 4, 2, 'rgba(255,255,255,.55)');
          } else if (kind === 'paper') {
            rr(k, -18, -12, 32, 24, 2, '#fff');
            k.fillStyle = '#b5aebd';
            for (let q = 0; q < 4; q++) k.fillRect(-13, -7 + q * 5, 22 - (q % 2) * 7, 2);
          } else if (kind === 'slipper') {
            for (const d of [-9, 10]) {
              oval(k, d, d * 0.3, 7, 15, col, 0.2);
              rr(k, d - 7, d * 0.3 - 7, 14, 6, 3, '#fff');
            }
          } else {
            rr(k, -16, -6, 24, 11, 5, col);
            rr(k, 2, -6, 11, 19, 5, col);
            rr(k, -16, -6, 6, 11, 3, '#fff');
          }
        },
        INK,
        0.25,
      );
      c.save();
      c.translate(x, y);
      stamp(c, b);
      c.restore();
    });
  }

  // Morning sun through both windows, dust in the beam, and a darker edge to the room.
  let sun, edgeDark;
  function light(c, st) {
    if (!sun) {
      sun = canvasOf(W / 2, H / 2);
      let k = sun.getContext('2d');
      k.scale(0.5, 0.5);
      const beam = (pts, x0, y0, x1, y1, a) => {
        const g = k.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, `rgba(255,214,120,${a})`);
        g.addColorStop(1, 'rgba(255,190,90,0)');
        poly(k, pts, g);
      };
      k.filter = 'blur(5px)';
      beam(
        [
          [735, 60],
          [808, 60],
          [560, 640],
          [360, 640],
        ],
        780,
        60,
        480,
        620,
        0.5,
      );
      beam(
        [
          [818, 60],
          [892, 60],
          [770, 640],
          [585, 640],
        ],
        860,
        60,
        680,
        620,
        0.5,
      );
      beam(
        [
          [1156, 50],
          [1252, 50],
          [1130, 690],
          [880, 690],
        ],
        1200,
        50,
        1010,
        690,
        0.42,
      );
      k.filter = 'none';
      edgeDark = canvasOf(W / 2, H / 2);
      k = edgeDark.getContext('2d');
      const g = k.createRadialGradient(320, 176, 130, 320, 190, 400);
      g.addColorStop(0, 'rgba(50,14,80,0)');
      g.addColorStop(0.6, 'rgba(50,14,80,.12)');
      g.addColorStop(1, 'rgba(40,8,70,.58)');
      k.fillStyle = g;
      k.fillRect(0, 0, W / 2, H / 2);
    }
    c.drawImage(edgeDark, 0, 0, W, H);
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.82 + Math.sin(st.t * 0.7) * 0.1;
    c.drawImage(sun, 0, 0, W, H);
    c.restore();
    for (let i = 0; i < 26; i++) {
      const q = (st.t * (0.018 + (i % 5) * 0.004) + i * 0.137) % 1,
        x = 840 - q * 330 + Math.sin(st.t * 0.6 + i * 2.1) * 30 + (i % 4) * 26,
        y = 100 + q * 500 + Math.cos(st.t * 0.4 + i) * 18;
      oval(c, x, y, 1.3 + (i % 3) * 0.7, 1.3 + (i % 3) * 0.7, `rgba(255,248,210,${Math.sin(q * 3.14) * 0.75})`);
    }
    if (st.tense) {
      const g = c.createRadialGradient(640, 360, 380, 640, 360, 780);
      g.addColorStop(0, 'rgba(255,40,40,0)');
      g.addColorStop(1, `rgba(240,30,50,${st.tense * (0.42 + Math.sin(st.t * 9) * 0.16)})`);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }
  }

  // The character is repainted every frame, then inked the same way as the room.
  let work;
  function you(c, p, st) {
    const k = 2,
      w = 200,
      h = 250;
    if (!work) work = [0, 1, 2].map(() => canvasOf(w * k, h * k));
    shadow(c, p.x, p.y + 2, 34, 11);
    const a = work[0].getContext('2d');
    a.setTransform(1, 0, 0, 1, 0, 0);
    a.clearRect(0, 0, w * k, h * k);
    a.scale(k, k);
    baking = [];
    person(a, { ...p, x: 100, y: 222 }, st);
    baking = null;
    finish(work[0], w, h, k, INK, 0.22, work[1], work[2]);
    c.drawImage(work[1], p.x - 100, p.y - 222, w, h);
  }

  let cached;
  function scene(c, st) {
    if (!cached) {
      cached = canvasOf(W * 2, H * 2);
      const k = cached.getContext('2d');
      k.scale(2, 2);
      backdrop(k);
    }
    c.drawImage(cached, 0, 0, W, H);
    curtains(c, st.t);
    // wall clock runs with the morning
    const h = st.clock || 480;
    oval(c, 657, 26, 21, 21, C.ink);
    oval(c, 657, 26, 17, 17, '#fff');
    c.strokeStyle = C.ink;
    c.lineCap = 'round';
    for (const [a, l, w] of [
      [(h / 720) * 6.283, 8, 4],
      [(h / 60) * 6.283, 13, 2.5],
    ]) {
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(657, 26);
      c.lineTo(657 + Math.sin(a) * l, 26 - Math.cos(a) * l);
      c.stroke();
    }
    // ceiling fan shadow turning on the floor
    c.save();
    c.translate(860, 380);
    c.scale(1, 0.42);
    c.rotate(st.t * 1.7);
    for (let i = 0; i < 3; i++) {
      c.rotate(2.0944);
      rr(c, 14, -17, 150, 34, 15, 'rgba(110,50,30,.09)');
    }
    c.restore();
    oval(c, 860, 380, 20, 9, 'rgba(110,50,30,.1)');
    clutter(c, st.mess || 0);
    const list = FURNITURE.map((f, i) => ({ y: f.y, d: () => furniture(c, i, st) }));
    list.push({ y: 238.2, d: () => moving(c, st) });
    for (const it of st.placed) {
      if (it.spot === 'head') continue;
      const s = SPOTS[it.spot],
        f = it.pop == null ? 1 : Math.min(1, it.pop);
      const base = s.stand[1] - 27,
        stack = it.slot || 0;
      list.push({
        y: base + 0.5,
        d: () => item(c, it.item, s.put[0] - stack * 24, s.put[1] - (1 - f) * 20, 1.05, 0.15 - stack * 0.2),
      });
    }
    // trouble you can see: a buzzing phone, a smoking iron
    const ringing = (spot) => st.alerts && st.alerts.some((a) => a.spot === spot);
    if (ringing('sofa'))
      list.push({
        y: 503,
        d: () => {
          const j = Math.sin(st.t * 60) * 2;
          rr(c, 622 + j, 440, 22, 36, 5, C.ink);
          rr(c, 625 + j, 444, 16, 27, 2, '#7df0a0');
          c.strokeStyle = C.coral;
          c.lineWidth = 4;
          for (const k of [-1, 1]) {
            c.beginPath();
            c.arc(633, 458, 26 + Math.sin(st.t * 12) * 3, k > 0 ? -0.6 : 2.54, k > 0 ? 0.6 : 3.74);
            c.stroke();
          }
        },
      });
    if (ringing('iron'))
      list.push({
        y: 629,
        d: () => {
          for (let i = 0; i < 5; i++) {
            const q = (st.t * 0.7 + i / 5) % 1;
            oval(
              c,
              926 + Math.sin(q * 6 + i) * 9,
              532 - q * 60,
              7 + q * 13,
              6 + q * 11,
              `rgba(90,75,105,${0.55 * (1 - q)})`,
            );
          }
        },
      });
    if (st.player) list.push({ y: st.player.y, d: () => you(c, st.player, st) });
    if (st.ghost)
      list.push({
        y: st.ghost.y,
        d: () => {
          c.save();
          c.globalAlpha = 0.5;
          you(c, st.ghost, st);
          c.restore();
        },
      });
    list.sort((a, b) => a.y - b.y).forEach((o) => o.d());
    if (!st.flat) light(c, st);
  }

  root.Art = { W, H, WALL, C, FONT, SPOTS, SOLID, rr, oval, poly, text, wrap, item, scene, person: you, shadow, glow };
})(this);
