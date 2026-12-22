// Everything you see is drawn here with canvas shapes. No image files.
(function (root) {
  const W = 1280, // what you see
    H = 720,
    HOME = 2960, // how wide the whole flat is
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

  // Six rooms side by side. `mid` is where you end up when you jump to one.
  const ROOMS = [
    { id: 'hall', name: 'Hall', x: 0, w: 440, mid: [220, 330] },
    { id: 'kitchen', name: 'Kitchen', x: 440, w: 620, mid: [720, 340] },
    { id: 'living', name: 'Living room', x: 1060, w: 640, mid: [1380, 340] },
    { id: 'bedroom', name: 'Bedroom', x: 1700, w: 580, mid: [1930, 340] },
    { id: 'washroom', name: 'Washroom', x: 2280, w: 320, mid: [2430, 340] },
    { id: 'balcony', name: 'Balcony', x: 2600, w: 360, mid: [2780, 340] },
  ];
  const roomAt = (x) => ROOMS.find((q) => x < q.x + q.w) || ROOMS[5];

  // Where you stand, where a put-down item sits, and the clickable box.
  const SPOTS = {
    door: { label: 'Door lock', stand: [96, 266], put: [142, 150], box: [40, 52, 118, 190] },
    bowl: { label: 'Key bowl', stand: [312, 266], put: [312, 158], box: [262, 140, 104, 100] },
    fridge: { label: 'Fridge', stand: [490, 266], put: [542, 152], box: [488, 48, 90, 192] },
    stove: { label: 'Stove', stand: [682, 266], put: [752, 152], box: [610, 110, 200, 130] },
    washer: { label: 'Washing machine', stand: [890, 266], put: [890, 146], box: [846, 138, 90, 102] },
    desk: { label: 'Desk', stand: [1412, 266], put: [1456, 158], box: [1328, 120, 170, 120] },
    pooja: { label: 'Pooja shelf', stand: [1116, 266], put: [1180, 142], box: [1106, 60, 90, 180] },
    shelf: { label: 'Bookshelf', stand: [1611, 266], put: [1611, 118], box: [1552, 44, 118, 194] },
    wardrobe: { label: 'Wardrobe', stand: [1818, 266], put: [1818, 170], box: [1762, 44, 114, 196] },
    plant: { label: 'Tulsi pot', stand: [2706, 284], put: [2772, 188], box: [2718, 110, 88, 140] },
    table: { label: 'Dining table', stand: [810, 536], put: [890, 418], box: [730, 372, 200, 136] },
    sofa: { label: 'Sofa', stand: [1360, 536], put: [1440, 446], box: [1260, 398, 240, 112] },
    iron: { label: 'Ironing board', stand: [1881, 664], put: [1811, 552], box: [1771, 520, 170, 116] },
    bed: { label: 'Bed', stand: [2070, 604], put: [2100, 470], box: [1956, 370, 234, 206] },
    washroom: { label: 'Washroom sink', stand: [2427, 266], put: [2460, 176], box: [2364, 82, 122, 160] },
  };
  const SOLID = [
    [732, 424, 196, 82],
    [1262, 430, 236, 78],
    [1781, 596, 150, 38],
    [1958, 420, 230, 152],
    ...ROOMS.slice(1).map((q) => [q.x - 11, 610, 22, 110]),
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
    } else if (kind === 'biscuits') {
      // a box of Karachi biscuits
      rr(c, -21, -11, 42, 28, 3, '#c21f3a');
      rr(c, -21, -16, 42, 9, 3, '#e8455a');
      rr(c, -16, -3, 32, 16, 2, '#fff3dc');
      for (const x of [-9, 0, 9]) {
        rr(c, x - 4, 1, 8, 8, 2, '#e0a050');
        oval(c, x - 1, 4, 1.4, 1.4, '#ef2d6d');
        oval(c, x + 2, 6, 1.2, 1.2, '#22915a');
      }
      rr(c, -15, -13, 30, 3, 1, '#ffcf3d');
    } else if (kind === 'ticket') {
      c.rotate(-0.14);
      rr(c, -21, -12, 42, 25, 3, '#fff');
      rr(c, -21, -12, 42, 8, [3, 3, 0, 0], '#2768d8');
      rr(c, -16, 0, 17, 3, 1, '#8b9ab3');
      rr(c, -16, 6, 12, 3, 1, '#8b9ab3');
      for (let i = 0; i < 4; i++) c.fillRect(6 + i * 3, -1, i % 2 ? 1 : 2, 10);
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
  const LOOKS = {
    hall: {
      wall: ['#e8902c', '#f7b03e', '#ffc65c'],
      panel: ['#a5562c', '#8a4320', '#bd6a38'],
      tile: ['#dca873', '#f3d9ae'],
    },
    kitchen: {
      wall: ['#118a86', '#1fb0a5', '#2cc0b0'],
      panel: ['#0e6f68', '#0b5d59', '#138078'],
      tile: ['#8fb7bd', '#f4efe2'],
    },
    living: {
      wall: ['#4350ad', '#5a6ace', '#7383e2'],
      panel: ['#353f93', '#2c357f', '#4753ab'],
      tile: ['#dca873', '#f3d9ae'],
    },
    bedroom: { wall: ['#d45f86', '#ea82a1', '#f59db5'], panel: ['#a83f68', '#8f3158', '#bf517b'] },
    washroom: { wall: ['#7cc9dc', '#97dcea', '#b4ebf4'], tile: ['#7cc6d8', '#dff6fa'] },
    amma: {
      wall: ['#3a8a56', '#4fa56d', '#6abf86'],
      panel: ['#2c6b43', '#235a37', '#3a7f53'],
      tile: ['#a83f2c', '#c2553c'],
    },
    balcony: { tile: ['#c9a58a', '#e2c6a8'] },
  };
  function wallOf(c, q) {
    const look = LOOKS[q.id],
      g = c.createLinearGradient(0, 0, 0, WALL);
    look.wall.forEach((col, i) => g.addColorStop([0, 0.35, 1][i], col));
    c.fillStyle = g;
    c.fillRect(q.x, 0, q.w, WALL);
    if (q.id === 'washroom') {
      c.strokeStyle = 'rgba(255,255,255,.55)';
      c.lineWidth = 2;
      c.beginPath();
      for (let y = 4; y < WALL; y += 29) (c.moveTo(q.x, y), c.lineTo(q.x + q.w, y));
      for (let x = 14; x < q.w; x += 32) (c.moveTo(q.x + x, 0), c.lineTo(q.x + x, WALL));
      c.stroke();
      for (let i = 0; i < 10; i++) rr(c, q.x + 15 + i * 32, 121, 30, 27, 1, i % 2 ? '#2f8fb5' : '#ffcf5a');
      return;
    }
    // block-print wallpaper
    for (let n = 0; n < q.w / 39; n++)
      for (let r = 0; r < 5; r++) {
        const x = q.x + 18 + n * 39 + (r % 2) * 19,
          y = 18 + r * 38;
        for (let i = 0; i < 4; i++)
          oval(c, x + Math.cos(i * 1.571) * 5, y + Math.sin(i * 1.571) * 5, 3.4, 3.4, 'rgba(255,240,190,.15)');
        oval(c, x, y, 2, 2, 'rgba(255,225,120,.35)');
      }
    // panelling
    c.fillStyle = look.panel[0];
    c.fillRect(q.x, 184, q.w, 52);
    const n = Math.round(q.w / 56),
      pw = q.w / n;
    for (let i = 0; i < n; i++) {
      rr(c, q.x + 5 + i * pw, 194, pw - 10, 32, 4, look.panel[1]);
      rr(c, q.x + 7 + i * pw, 196, pw - 12, 30, 4, look.panel[2]);
    }
    c.fillStyle = '#ffcf5a';
    c.fillRect(q.x, 181, q.w, 4);
    c.fillStyle = C.ink;
    c.fillRect(q.x, 185, q.w, 2);
  }
  // Morning over the city: old towers, new towers and a clothes line.
  function skyline(c, q) {
    const g = c.createLinearGradient(0, 0, 0, WALL);
    g.addColorStop(0, '#6cc9ee');
    g.addColorStop(0.7, '#ffe1a6');
    g.addColorStop(1, '#ffc58a');
    c.fillStyle = g;
    c.fillRect(q.x, 0, q.w, WALL);
    glow(c, q.x + 278, 88, 120, 'rgba(255,246,190,.95)');
    oval(c, q.x + 278, 88, 24, 24, '#fff6c8');
    for (const [x, y, k] of [
      [70, 44, 1],
      [180, 28, 0.7],
      [320, 40, 0.8],
    ])
      for (const [dx, dy, rx] of [
        [0, 0, 30],
        [-22, 5, 18],
        [22, 4, 20],
      ])
        oval(c, q.x + x + dx * k, y + dy * k, rx * k, 10 * k, 'rgba(255,255,255,.85)');
    [
      [0, 130, 44, '#c9a7c9'],
      [40, 104, 34, '#b592c4'],
      [190, 118, 40, '#c9a7c9'],
      [232, 142, 52, '#b592c4'],
      [318, 112, 42, '#c9a7c9'],
    ].forEach(([x, y, w, col]) => {
      c.fillStyle = col;
      c.fillRect(q.x + x, y, w, WALL - y);
      c.fillStyle = 'rgba(255,240,190,.75)';
      for (let r = 0; r < 6; r++)
        for (let n = 0; n < w / 13 - 1; n++)
          if ((r * 3 + n * 5 + x) % 4) c.fillRect(q.x + x + 7 + n * 13, y + 10 + r * 17, 6, 9);
    });
    // the round one in Hitec City
    rr(c, q.x + 92, 78, 84, 170, [42, 42, 0, 0], '#8e6bb0');
    for (let r = 0; r < 8; r++) rr(c, q.x + 98, 98 + r * 17, 72, 9, 4, r % 2 ? '#c4b0dd' : '#a98bcb');
    rr(c, q.x + 120, 128, 28, 110, 3, '#6f4f94');
    // clothes line
    c.strokeStyle = C.ink;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(q.x, 64);
    c.quadraticCurveTo(q.x + 180, 88, q.x + q.w, 60);
    c.stroke();
  }
  function floorOf(c, q) {
    const look = LOOKS[q.id],
      depth = H - WALL,
      rows = 9,
      edge = (i) => WALL + depth * ((i / rows) ** 1.28 * 0.86 + (i / rows) * 0.14),
      size = q.id === 'washroom' ? 40 : 66,
      half = Math.ceil(q.w / size / 1.4),
      across = (i, y) => q.x + q.w / 2 + i * size * (0.8 + (0.36 * (y - WALL)) / depth);
    if (!look.tile) {
      // bedroom: floorboards
      const wood = ['#c98550', '#d8965e', '#bf7a47', '#d08d56'];
      for (let i = 0; i < 12; i++) {
        const y0 = WALL + depth * (i / 12) ** 1.2,
          y1 = WALL + depth * ((i + 1) / 12) ** 1.2;
        let x = q.x - ((i * 97) % 160);
        for (let n = 0; x < q.x + q.w; n++) {
          const w = 150 + ((i * 53 + n * 71) % 90);
          c.fillStyle = wood[(i * 3 + n * 5) % 4];
          c.fillRect(x, y0, w, y1 - y0);
          c.fillStyle = 'rgba(100,45,25,.16)';
          c.fillRect(x + 14, y0 + (y1 - y0) * 0.4, w - 50, 2);
          c.fillRect(x + 40, y0 + (y1 - y0) * 0.7, w - 80, 2);
          c.fillStyle = 'rgba(90,35,25,.45)';
          c.fillRect(x, y0, 2, y1 - y0);
          x += w;
        }
        c.fillRect(q.x, y0, q.w, 2);
      }
      return;
    }
    for (let i = 0; i < rows; i++) {
      const a = edge(i),
        b = edge(i + 1);
      for (let n = -half; n < half; n++) {
        const dark = (i + n) & 1,
          cell = [
            [across(n, a), a],
            [across(n + 1, a), a],
            [across(n + 1, b), b],
            [across(n, b), b],
          ];
        poly(c, cell, look.tile[dark ? 0 : 1]);
        poly(c, cell, `rgba(120,50,30,${Math.abs(Math.sin(i * 12.9 + n * 78.2)) * 0.07})`);
        if (dark && size > 50) {
          const y = (a + b) / 2,
            x = across(n + 0.5, y),
            u = (b - a) * 0.26;
          poly(
            c,
            [
              [x, y - u],
              [x + u * 1.3, y],
              [x, y + u],
              [x - u * 1.3, y],
            ],
            'rgba(120,50,30,.2)',
          );
          oval(c, x, y, u * 0.34, u * 0.26, look.tile[1]);
        }
      }
    }
    c.strokeStyle = 'rgba(110,50,30,.2)';
    c.lineWidth = 1.5;
    c.beginPath();
    for (let i = 1; i < rows; i++) (c.moveTo(q.x, edge(i)), c.lineTo(q.x + q.w, edge(i)));
    for (let n = -half; n <= half; n++) (c.moveTo(across(n, WALL), WALL), c.lineTo(across(n, H), H));
    c.stroke();
  }
  function backdrop(c) {
    for (const q of ROOMS) {
      c.save();
      c.beginPath();
      c.rect(q.x, 0, q.w, H);
      c.clip();
      q.id === 'balcony' ? skyline(c, q) : wallOf(c, q);
      floorOf(c, q);
      const f = c.createLinearGradient(0, WALL, 0, WALL + 90);
      f.addColorStop(0, 'rgba(70,20,60,.5)');
      f.addColorStop(0.35, 'rgba(70,20,60,.16)');
      f.addColorStop(1, 'rgba(70,20,60,0)');
      c.fillStyle = f;
      c.fillRect(q.x, WALL, q.w, 90);
      // each room is a touch darker along its walls
      const g = c.createLinearGradient(q.x, 0, q.x + q.w, 0);
      g.addColorStop(0, 'rgba(50,14,80,.34)');
      g.addColorStop(0.14, 'rgba(50,14,80,0)');
      g.addColorStop(0.86, 'rgba(50,14,80,0)');
      g.addColorStop(1, 'rgba(50,14,80,.34)');
      c.fillStyle = g;
      c.fillRect(q.x, 0, q.w, H);
      c.restore();
    }
    const flat = (key, dx, x, y, w, h, paint) => {
      c.save();
      c.translate(dx, 0);
      stamp(c, bake(key, x, y, w, h, paint, INK, 0.2));
      c.restore();
    };
    flat('rug', 740, 480, 432, 320, 180, (c) => {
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
    flat('mat', 0, 56, 248, 82, 36, (c) => {
      rr(c, 60, 252, 74, 28, 6, '#7b4bb3');
      rr(c, 66, 257, 62, 18, 4, '#9a69d1');
      text(c, 'namaste', 97, 266, 12, '#ffe27a');
    });
    flat('rug2', 0, 2360, 262, 134, 60, (c) => {
      oval(c, 2427, 292, 62, 24, '#2768d8');
      oval(c, 2427, 291, 50, 17, '#4b8cf5');
      oval(c, 2427, 290, 34, 10, '#8fd9ff');
    });
    for (const f of FITTINGS) flat(...f);
    // the walls between rooms, cut open so you can see in
    for (const q of ROOMS.slice(1)) {
      flat('post ' + q.id, 0, q.x - 13, -8, 26, WALL + 26, (c) => {
        rr(c, q.x - 11, -6, 22, WALL + 20, 2, '#fff1d6');
        c.fillStyle = '#e4c79b';
        c.fillRect(q.x + 4, -6, 7, WALL + 20);
        c.fillStyle = '#b8683a';
        c.fillRect(q.x - 11, WALL - 2, 22, 16);
      });
      c.fillStyle = 'rgba(70,20,60,.2)';
      c.fillRect(q.x - 11, WALL + 18, 22, 360);
      c.fillStyle = 'rgba(255,240,205,.35)';
      c.fillRect(q.x - 8, WALL + 18, 16, 360);
    }
  }

  // Doors, windows and frames: name, how far along the flat, box, painter.
  const FITTINGS = [
    [
      'front door',
      0,
      20,
      34,
      156,
      208,
      (c) => {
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
      },
    ],
    [
      'tiles',
      212,
      386,
      24,
      226,
      130,
      (c) => {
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
      },
    ],
    [
      'window',
      600,
      700,
      10,
      226,
      152,
      (c) => {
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
      },
    ],
    [
      'calendar',
      330,
      622,
      46,
      70,
      84,
      (c) => {
        rr(c, 628, 52, 58, 72, 3, '#fff');
        rr(c, 628, 52, 58, 20, 3, C.pink);
        c.fillStyle = '#c9c2d2';
        for (let r = 0; r < 4; r++) for (let q = 0; q < 5; q++) c.fillRect(635 + q * 10, 80 + r * 10, 6, 5);
        oval(c, 638 + 20, 103, 6, 5, '#ff5a4e88');
      },
    ],
    [
      'photo',
      90,
      174,
      50,
      96,
      72,
      (c) => {
        rr(c, 180, 56, 84, 60, 4, C.woodDark);
        rr(c, 186, 62, 72, 48, 2, '#ffe3a3');
        oval(c, 208, 82, 8, 9, '#b9744a');
        oval(c, 208, 77, 9, 7, '#30203a');
        rr(c, 196, 92, 24, 18, 6, '#8d3fae');
        oval(c, 236, 85, 8, 9, '#c98255');
        oval(c, 236, 79, 9, 6, '#30203a');
        rr(c, 224, 95, 24, 15, 6, C.pink);
      },
    ],
    [
      'hooks',
      0,
      378,
      60,
      48,
      170,
      (c) => {
        rr(c, 380, 70, 44, 10, 4, C.woodDark);
        rr(c, 384, 78, 16, 92, 8, '#7b4bb3');
        rr(c, 402, 80, 20, 56, 6, '#22915a');
        rr(c, 405, 100, 14, 18, 3, '#7fe0a8');
      },
    ],
    [
      'shelf',
      0,
      1548,
      40,
      126,
      200,
      (c) => {
        rr(c, 1552, 44, 118, 194, 5, '#a5562c');
        for (let r = 0; r < 4; r++) {
          rr(c, 1560, 52 + r * 46, 102, 38, 2, '#6b3319');
          for (let i = 0; i < 6; i++) {
            const h = 22 + ((r * 7 + i * 5) % 12);
            rr(
              c,
              1564 + i * 11,
              90 + r * 46 - h,
              9,
              h,
              1,
              ['#ef2d6d', '#ffb81c', '#2fb0a5', '#fff', '#7b4bb3'][(r + i) % 5],
            );
          }
          if (r % 2) oval(c, 1647, 80 + r * 46, 9, 10, '#d8592f');
          else rr(c, 1638, 70 + r * 46, 18, 20, 3, '#8fd9ff');
        }
      },
    ],
    [
      'bedroom window',
      0,
      1946,
      20,
      176,
      132,
      (c) => {
        rr(c, 1950, 26, 168, 122, 8, '#fff');
        const g = c.createLinearGradient(0, 30, 0, 140);
        g.addColorStop(0, '#7fd3f2');
        g.addColorStop(1, '#ffe9b8');
        rr(c, 1958, 34, 152, 106, 3, g);
        oval(c, 1990, 128, 34, 26, '#3aa04a');
        oval(c, 2040, 134, 40, 30, '#55b85f');
        oval(c, 2090, 126, 28, 28, '#3aa04a');
        c.fillStyle = '#8fdbe8';
        c.fillRect(1950, 141, 168, 7);
        c.fillStyle = '#fff';
        c.fillRect(2031, 34, 6, 106);
        c.fillRect(1958, 82, 152, 5);
        for (const [x, d] of [
          [1948, 1],
          [2120, -1],
        ])
          poly(
            c,
            [
              [x, 22],
              [x + 34 * d, 22],
              [x + 14 * d, 148],
              [x, 148],
            ],
            '#ffcf5a',
          );
      },
    ],
    [
      'posters',
      0,
      2180,
      36,
      70,
      120,
      (c) => {
        rr(c, 2184, 40, 60, 78, 3, '#fff');
        rr(c, 2189, 45, 50, 68, 2, '#4350ad');
        oval(c, 2214, 74, 17, 17, '#ffcf5a');
        poly(
          c,
          [
            [2194, 113],
            [2214, 82],
            [2234, 113],
          ],
          '#ef2d6d',
        );
        rr(c, 2192, 126, 46, 26, 3, '#7fe0d4');
      },
    ],
    [
      'towel',
      0,
      2300,
      90,
      54,
      112,
      (c) => {
        rr(c, 2302, 94, 50, 7, 3, '#8b9ab3');
        rr(c, 2308, 98, 38, 96, 4, C.pink);
        c.fillStyle = '#fff';
        c.fillRect(2308, 168, 38, 6);
        c.fillRect(2308, 178, 38, 3);
      },
    ],
    [
      'bucket',
      0,
      2512,
      20,
      74,
      236,
      (c) => {
        rr(c, 2546, 28, 7, 120, 3, '#8b9ab3');
        rr(c, 2528, 26, 26, 8, 4, '#8b9ab3');
        poly(
          c,
          [
            [2518, 40],
            [2544, 40],
            [2540, 32],
            [2522, 32],
          ],
          '#c3cddd',
        );
        rr(c, 2538, 142, 24, 10, 4, '#8b9ab3');
        poly(
          c,
          [
            [2520, 196],
            [2578, 196],
            [2570, 248],
            [2528, 248],
          ],
          '#ef2d6d',
        );
        oval(c, 2549, 196, 29, 7, '#8fd9ff');
        rr(c, 2554, 184, 24, 16, 4, '#2f74ea');
      },
    ],
    [
      'railing',
      0,
      2608,
      66,
      356,
      180,
      (c) => {
        rr(c, 2612, 176, 352, 9, 4, '#5b3a7d');
        for (let i = 0; i < 20; i++) rr(c, 2618 + i * 18, 184, 5, 50, 1, '#5b3a7d');
        rr(c, 2612, 230, 352, 10, 2, '#7b4bb3');
        poly(
          c,
          [
            [2632, 72],
            [2690, 77],
            [2686, 146],
            [2636, 140],
          ],
          '#ef2d6d',
        );
        poly(
          c,
          [
            [2826, 74],
            [2868, 71],
            [2872, 130],
            [2828, 132],
          ],
          '#ffcf5a',
        );
        poly(
          c,
          [
            [2886, 70],
            [2932, 67],
            [2930, 116],
            [2890, 118],
          ],
          '#7fe0d4',
        );
      },
    ],
  ];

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
    c.rotate(p.lean || 0);
    c.scale(1.22, 1.22);
    shadow(c, 0, 2, 26, 8);
    const hair = p.amma ? '#6f6779' : '#30203a',
      cloth = p.amma ? ['#8d3fae', '#6f2c8d', '#ffcf5a'] : [C.marigold, '#ea9a00', '#fff'];
    // legs in checked pyjamas
    for (const s of [-1, 1]) {
      const l = side ? step * s * 11 : 0,
        lift = side ? 0 : Math.max(0, step * s) * 8;
      rr(c, s * 8 - 7 + l, -30 - lift, 14, 26, 5, s < 0 ? '#3d63c9' : '#4b76e0');
      rr(c, s * 8 - 8 + l + side * 3, -8 - lift, 17, 9, 5, '#fff');
    }
    c.translate(0, -bob);
    // body, or a saree for Amma
    if (p.amma) {
      poly(
        c,
        [
          [-19, -40],
          [19, -40],
          [25, -2],
          [-25, -2],
        ],
        cloth[0],
      );
      rr(c, -25, -9, 50, 6, 2, cloth[2]);
    }
    rr(c, -21, -66, 42, 42, 14, cloth[0]);
    c.save();
    rr(c, -21, -66, 42, 42, 14);
    c.clip();
    c.fillStyle = cloth[1];
    c.fillRect(side < 0 ? -21 : 11, -66, 10, 42);
    c.fillStyle = cloth[2];
    if (p.amma)
      poly(
        c,
        [
          [-22, -66],
          [-8, -68],
          [22, -34],
          [22, -20],
        ],
        C.pink,
      );
    else c.fillRect(-21, -44, 42, 6);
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
      oval(c, 0, -92, 28, 26, hair);
      oval(c, 0, -120, 11, 10, hair);
    } else {
      c.save();
      c.beginPath();
      c.ellipse(0, -88, 26.5, 25.5, 0, 0, 7);
      c.clip();
      oval(c, side * -7, -108, 32, 19, hair);
      if (side) oval(c, -side * 27, -92, 14, 26, hair);
      c.restore();
      oval(c, side * -4, -118, 11, 10, hair);
      rr(c, side * -4 - 8, -112, 16, 5, 2, C.pink);
      if (p.amma) oval(c, side * 8, -95, 2.8, 2.8, '#d2201f');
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
  // How far each piece moves from where it was painted, [across, down].
  const PLACE = [90, 90, 190, 212, 234, 600, 190, 740, 1560, 560, 740, 975, 960, [2320, -412]].map((q) =>
    Array.isArray(q) ? q : [q, 0],
  );
  function shifted(c, i, paint) {
    c.save();
    c.translate(...PLACE[i]);
    paint();
    c.restore();
  }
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
    shifted(c, 4, () => {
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
    });
    shifted(c, 6, () => {
      if (!has('pooja')) {
        const f = Math.sin(st.t * 9) * 1.5 + Math.sin(st.t * 23);
        glow(c, 962, 132, 62 + f * 3, 'rgba(255,200,80,.6)');
        oval(c, 962, 133 - f * 0.3, 5, 10 + f, '#ffd84a');
        oval(c, 962, 137, 2.6, 5, '#ff7a1a');
      }
    });
    shifted(c, 3, () => {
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
    });
    shifted(c, 13, () => {
      if (has('washroom')) {
        rr(c, 98, 588, 6, 8, 2, '#4db7e8');
        for (let i = 0; i < 7; i++) {
          const p = (st.t * 1.8 + i / 7) % 1;
          oval(c, 101 + (i - 3) * 13 * p, 590 - Math.sin(p * 3.1) * 20, 3, 4, '#4db7e8');
        }
      }
    });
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
    c.save();
    c.translate(600, 0);
    cloth(714, 1);
    cloth(912, -1);
    rr(c, 700, 13, 226, 11, 5, C.ink);
    rr(c, 703, 15, 220, 6, 3, '#d98a55');
    c.restore();
  }

  // A flat that gets messier as the morning goes on. st.mess counts finished chores.
  const MESS = [
    [1000, 350, 'shirt', C.pink],
    [1620, 430, 'paper'],
    [190, 430, 'slipper', '#2768d8'],
    [2050, 332, 'shirt', '#7b4bb3'],
    [1130, 560, 'sock', C.marigold],
    [620, 610, 'paper'],
    [2470, 440, 'slipper', C.pink],
    [1780, 440, 'sock', C.coral],
    [330, 620, 'paper'],
    [2830, 480, 'shirt', C.marigold],
    [1570, 650, 'slipper', '#22915a'],
    [2380, 620, 'sock', C.pink],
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
      sun = canvasOf(HOME / 2, H / 2);
      let k = sun.getContext('2d');
      k.scale(0.5, 0.5);
      const beam = (pts, x0, y0, x1, y1, a) => {
        const g = k.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, `rgba(255,214,120,${a})`);
        g.addColorStop(1, 'rgba(255,190,90,0)');
        poly(k, pts, g);
      };
      k.filter = 'blur(5px)';
      // left edge at the window, right edge, how far left it lands, strength
      for (const [a, b, slide, power] of [
        [1335, 1408, 330, 0.5],
        [1418, 1492, 220, 0.5],
        [1962, 2030, 200, 0.42],
        [2040, 2108, 110, 0.42],
        [2620, 2950, 180, 0.4],
      ])
        beam(
          [
            [a, 60],
            [b, 60],
            [b - slide + 90, 650],
            [a - slide - 60, 650],
          ],
          a,
          60,
          a - slide,
          640,
          power,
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
    const [vx, vy, vw, vh] = st.view;
    c.drawImage(edgeDark, vx, vy, vw, vh);
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.82 + Math.sin(st.t * 0.7) * 0.1;
    c.drawImage(sun, vx / 2, vy / 2, vw / 2, vh / 2, vx, vy, vw, vh);
    c.restore();
    for (let i = 0; i < 26; i++) {
      const q = (st.t * (0.018 + (i % 5) * 0.004) + i * 0.137) % 1,
        x = (i % 2 ? 1440 : 2060) - q * 240 + Math.sin(st.t * 0.6 + i * 2.1) * 30 + (i % 4) * 26,
        y = 100 + q * 500 + Math.cos(st.t * 0.4 + i) * 18;
      oval(c, x, y, 1.3 + (i % 3) * 0.7, 1.3 + (i % 3) * 0.7, `rgba(255,248,210,${Math.sin(q * 3.14) * 0.75})`);
    }
    if (st.tense) {
      const g = c.createRadialGradient(vx + vw / 2, vy + vh / 2, vw * 0.3, vx + vw / 2, vy + vh / 2, vw * 0.61);
      g.addColorStop(0, 'rgba(255,40,40,0)');
      g.addColorStop(1, `rgba(240,30,50,${st.tense * (0.42 + Math.sin(st.t * 9) * 0.16)})`);
      c.fillStyle = g;
      c.fillRect(vx, vy, vw, vh);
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
  // st.cam is { vx, vy, z }: the corner you see and the zoom. Anything outside is skipped.
  function scene(c, st) {
    const cam = st.cam || { vx: 0, vy: 0, z: 1 },
      view = (st.view = [cam.vx, cam.vy, W / cam.z, H / cam.z]),
      seen = (x, w) => x < view[0] + view[2] && x + w > view[0];
    if (!cached) {
      cached = canvasOf(HOME * 2, H * 2);
      const k = cached.getContext('2d');
      k.scale(2, 2);
      backdrop(k);
    }
    c.drawImage(cached, ...view.map((v) => v * 2), ...view);
    curtains(c, st.t);
    // wall clock runs with the morning
    const h = st.clock || 480;
    oval(c, 987, 26, 21, 21, C.ink);
    oval(c, 987, 26, 17, 17, '#fff');
    c.strokeStyle = C.ink;
    c.lineCap = 'round';
    for (const [a, l, w] of [
      [(h / 720) * 6.283, 8, 4],
      [(h / 60) * 6.283, 13, 2.5],
    ]) {
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(987, 26);
      c.lineTo(987 + Math.sin(a) * l, 26 - Math.cos(a) * l);
      c.stroke();
    }
    // ceiling fan shadow turning on the floor
    c.save();
    c.translate(1390, 350);
    c.scale(1, 0.42);
    c.rotate(st.t * 1.7);
    for (let i = 0; i < 3; i++) {
      c.rotate(2.0944);
      rr(c, 14, -17, 150, 34, 15, 'rgba(110,50,30,.09)');
    }
    c.restore();
    oval(c, 1390, 350, 20, 9, 'rgba(110,50,30,.1)');
    clutter(c, st.mess || 0);
    for (const q of st.puffs || [])
      for (const d of [-9, 0, 9])
        oval(
          c,
          q.x + d * (1 + q.t * 3),
          q.y - q.t * 14,
          7 - q.t * 8,
          5 - q.t * 6,
          `rgba(255,250,235,${0.75 - q.t * 1.5})`,
        );
    const list = [];
    FURNITURE.forEach((f, i) => {
      if (seen(FRAMES[i][0] + PLACE[i][0], FRAMES[i][2]))
        list.push({ y: f.y + PLACE[i][1], d: () => shifted(c, i, () => furniture(c, i, st)) });
    });
    // front halves of the walls between rooms
    for (const q of ROOMS.slice(1))
      list.push({
        y: 716,
        d: () =>
          stamp(
            c,
            bake(
              'stub ' + q.id,
              q.x - 13,
              536,
              26,
              190,
              (k) => {
                rr(k, q.x - 11, 540, 22, 184, 3, '#fff1d6');
                k.fillStyle = '#e4c79b';
                k.fillRect(q.x + 4, 616, 7, 108);
                k.fillStyle = '#d9b98a';
                k.fillRect(q.x - 11, 612, 22, 5);
              },
              INK,
              0.2,
            ),
          ),
      });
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
          rr(c, 1362 + j, 440, 22, 36, 5, C.ink);
          rr(c, 1365 + j, 444, 16, 27, 2, '#7df0a0');
          c.strokeStyle = C.coral;
          c.lineWidth = 4;
          for (const k of [-1, 1]) {
            c.beginPath();
            c.arc(1373, 458, 26 + Math.sin(st.t * 12) * 3, k > 0 ? -0.6 : 2.54, k > 0 ? 0.6 : 3.74);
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
              1901 + Math.sin(q * 6 + i) * 9,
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

  // Amma's house at Sankranti, for the end of the story.
  let nest;
  function ammaHouse(c, st) {
    const q = { id: 'amma', x: 0, w: W };
    if (!nest) {
      nest = canvasOf(W * 2, H * 2);
      const k = nest.getContext('2d');
      k.scale(2, 2);
      wallOf(k, q);
      floorOf(k, q);
      const f = k.createLinearGradient(0, WALL, 0, WALL + 90);
      f.addColorStop(0, 'rgba(70,20,60,.5)');
      f.addColorStop(1, 'rgba(70,20,60,0)');
      k.fillStyle = f;
      k.fillRect(0, WALL, W, 90);
      const flat = (key, x, y, w, h, paint) => stamp(k, bake('nest ' + key, x, y, w, h, paint, INK, 0.2));
      flat('door', 60, 26, 170, 214, (c) => {
        rr(c, 70, 40, 150, 198, 6, '#7c3d20');
        rr(c, 82, 52, 126, 186, 4, '#ffe9b8');
        c.fillStyle = '#8fd6ee';
        c.fillRect(82, 52, 126, 120);
        oval(c, 120, 180, 46, 34, '#3aa04a');
        oval(c, 180, 184, 40, 30, '#55b85f');
        for (let i = 0; i < 15; i++)
          oval(c, 68 + i * 11, 40 + Math.sin((i / 14) * 9.4) ** 2 * 10, 7, 7, i % 2 ? '#ff8a00' : C.marigold);
      });
      flat('photos', 300, 40, 260, 100, (c) => {
        for (const [x, y, col] of [
          [310, 50, '#ffe3a3'],
          [396, 60, '#bfeefb'],
          [482, 48, '#ffc2d4'],
        ]) {
          rr(c, x, y, 70, 78, 4, C.woodDark);
          rr(c, x + 6, y + 6, 58, 66, 2, col);
          oval(c, x + 35, y + 33, 11, 12, '#b9744a');
          oval(c, x + 35, y + 25, 12, 8, '#30203a');
          rr(c, x + 18, y + 48, 34, 24, 9, col === '#ffe3a3' ? C.pink : '#2768d8');
        }
      });
      flat('radio', 1010, 120, 200, 120, (c) => {
        rr(c, 1020, 176, 180, 62, 5, C.wood);
        rr(c, 1030, 186, 76, 44, 3, '#8a4320');
        rr(c, 1114, 186, 76, 44, 3, '#8a4320');
        rr(c, 1044, 134, 82, 42, 6, '#22915a');
        oval(c, 1066, 155, 13, 13, '#bdf0cb');
        rr(c, 1086, 144, 32, 10, 2, '#ffe27a');
        oval(c, 1164, 162, 13, 13, '#d8592f');
        oval(c, 1158, 142, 9, 15, '#3fae52', -0.3);
        oval(c, 1172, 142, 9, 15, '#3fae52', 0.3);
      });
      flat('rug', 360, 440, 560, 200, (c) => {
        oval(c, 640, 540, 270, 92, '#7b4bb3');
        oval(c, 640, 540, 246, 80, '#ffb81c');
        oval(c, 640, 540, 232, 73, '#d92c5f');
        oval(c, 640, 540, 150, 44, '#f2557f');
        for (let i = 0; i < 24; i++)
          oval(
            c,
            640 + Math.cos(i * 0.2618) * 192,
            540 + Math.sin(i * 0.2618) * 58,
            9,
            5,
            i % 2 ? '#fff' : '#ffe27a',
            0,
          );
      });
    }
    c.drawImage(nest, 0, 0, W, H);
    // kites on a string
    c.strokeStyle = C.ink;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, 14);
    c.quadraticCurveTo(640, 72, W, 14);
    c.stroke();
    for (let i = 0; i < 13; i++) {
      const u = (i + 0.5) / 13,
        x = u * W,
        y = 14 + 116 * u * (1 - u),
        big = i % 2 ? 24 : 32,
        col = [C.pink, C.marigold, '#2768d8', '#fff', '#ff7a1a'][i % 5];
      c.save();
      c.translate(x, y);
      c.rotate(Math.sin(st.t * 1.8 + i) * 0.13);
      c.lineJoin = 'round';
      poly(
        c,
        [
          [0, 0],
          [big, big],
          [0, big * 2.2],
          [-big, big],
        ],
        col,
      );
      c.stroke();
      poly(
        c,
        [
          [0, 3],
          [0, big * 2],
          [-big + 5, big],
        ],
        'rgba(255,255,255,.3)',
      );
      poly(
        c,
        [
          [0, big * 2.2],
          [9, big * 2.2 + 14],
          [-9, big * 2.2 + 14],
        ],
        C.coral,
      );
      c.restore();
    }
    // the pongal pot, boiling over for luck
    stamp(
      c,
      bake(
        'pongal',
        520,
        400,
        240,
        160,
        (c) => {
          shadow(c, 640, 540, 100, 12);
          for (const x of [566, 700]) rr(c, x, 498, 14, 44, 3, C.woodDark);
          rr(c, 546, 482, 188, 22, 9, '#e09a63');
          oval(c, 640, 452, 46, 34, '#c8602f');
          oval(c, 640, 444, 44, 26, '#e07a42');
          rr(c, 606, 414, 68, 12, 6, '#a5481f');
          for (let i = 0; i < 7; i++) oval(c, 608 + i * 11, 452, 4, 4, i % 2 ? '#fff' : C.marigold);
          for (let i = 0; i < 5; i++) oval(c, 614 + i * 13, 413, 10, 7, '#fffdf0');
          oval(c, 570, 478, 22, 6, '#fff');
          for (const x of [560, 572, 582]) oval(c, x, 472, 9, 6, '#d98a3a');
          oval(c, 706, 478, 20, 6, '#3fae52');
          oval(c, 706, 472, 10, 6, '#ffcf3d');
        },
        INK,
        0.25,
      ),
    );
    for (let i = 0; i < 6; i++) {
      const u = (st.t * 0.5 + i / 6) % 1;
      oval(
        c,
        640 + Math.sin(u * 6 + i * 2) * (9 + u * 12),
        404 - u * 74,
        7 + u * 13,
        6 + u * 10,
        `rgba(255,255,255,${0.55 * (1 - u)})`,
      );
    }
    for (const who of st.people.slice().sort((a, b) => a.y - b.y)) you(c, who, st);
    light(c, { ...st, view: [0, 0, W, H], t: st.t });
  }

  root.Art = {
    ammaHouse,
    W,
    H,
    HOME,
    ROOMS,
    roomAt,
    WALL,
    C,
    FONT,
    SPOTS,
    SOLID,
    rr,
    oval,
    poly,
    text,
    wrap,
    item,
    scene,
    person: you,
    shadow,
    glow,
  };
})(this);
