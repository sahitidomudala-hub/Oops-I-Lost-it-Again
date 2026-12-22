// The little picture you play with while your hands are full. One painter for each chore.
// Every painter works in a 420 by 200 box and gets the chore's state plus `v`, the moving mark from 0 to 1.
(function (root) {
  const { C, rr, oval, poly, text, glow } = Art;
  const PW = 420,
    PH = 200;
  const ink = (c, w = 4) => {
    c.strokeStyle = C.ink;
    c.lineWidth = w;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.stroke();
  };
  const box = (c, x, y, w, h, r, fill, line) => {
    rr(c, x, y, w, h, r, fill);
    ink(c, line);
  };
  // The green part of a tall gauge, drawn across whatever is filling up.
  function goalLine(c, m, x, w, low, high) {
    const y = (v) => low - (low - high) * v,
      top = y(m.at + m.width / 2),
      tall = y(m.at - m.width / 2) - top;
    c.fillStyle = 'rgba(53,184,92,.45)';
    c.fillRect(x, top, w, tall);
    c.fillStyle = '#22915a';
    c.fillRect(x, top, w, 3);
    c.fillRect(x, top + tall - 3, w, 3);
    poly(
      c,
      [
        [x + w + 6, top + tall / 2],
        [x + w + 24, top + tall / 2 - 11],
        [x + w + 24, top + tall / 2 + 11],
      ],
      '#22915a',
    );
  }

  const PICTURES = {
    // milk climbing up the pan
    stove(c, m, v, t) {
      c.fillStyle = '#ffe9c9';
      c.fillRect(0, 0, PW, PH);
      for (let i = 0; i < 9; i++)
        for (let j = 0; j < 4; j++) if ((i + j) % 2) rr(c, i * 47, j * 44, 47, 44, 0, '#f7c6a0');
      box(c, -10, 176, 440, 40, 0, '#5b4a6b');
      if (!m.done)
        for (let i = 0; i < 9; i++) {
          const x = 142 + i * 17,
            f = Math.sin(t * 18 + i * 2) * 5;
          poly(
            c,
            [
              [x - 8, 180],
              [x, 158 - f],
              [x + 8, 180],
            ],
            i % 2 ? '#2f74ea' : '#4db7e8',
          );
        }
      box(c, 290, 78, 96, 18, 8, '#3b2c49');
      rr(c, 122, 22, 176, 140, [6, 6, 22, 22], '#dfe6f0');
      const y = 152 - 122 * v;
      c.save();
      rr(c, 128, 22, 164, 134, [2, 2, 18, 18]);
      c.clip();
      c.fillStyle = '#fff';
      c.fillRect(120, y, 190, 150);
      for (let i = 0; i < 11; i++)
        oval(c, 130 + i * 16.5, y + Math.sin(t * 11 + i * 1.7) * 4, 13, 9, i % 2 ? '#fff' : '#fff7df');
      c.fillStyle = 'rgba(120,90,140,.12)';
      c.fillRect(120, y + 12, 190, 150);
      goalLine(c, m, 128, 164, 152, 30);
      c.restore();
      rr(c, 122, 22, 176, 140, [6, 6, 22, 22]);
      ink(c, 5);
      const mid = 152 - 122 * m.at;
      poly(
        c,
        [
          [112, mid],
          [90, mid - 12],
          [90, mid + 12],
        ],
        '#22915a',
      );
      for (let i = 0; i < 4; i++) {
        const u = (t * 0.8 + i / 4) % 1;
        oval(
          c,
          170 + i * 28 + Math.sin(u * 6 + i) * 8,
          y - 14 - u * 40,
          8 + u * 9,
          7 + u * 7,
          `rgba(255,255,255,${0.7 * (1 - u)})`,
        );
      }
    },
    // water rising in the tulsi pot
    plant(c, m, v, t) {
      const g = c.createLinearGradient(0, 0, 0, PH);
      g.addColorStop(0, '#8adaf5');
      g.addColorStop(1, '#fff2c9');
      c.fillStyle = g;
      c.fillRect(0, 0, PW, PH);
      oval(c, 360, 34, 20, 20, '#fff6c8');
      box(c, -10, 184, 440, 30, 0, '#7b4bb3');
      const glad = m.done ? Math.sin(t * 9) * 5 : 0;
      c.strokeStyle = '#2d7a3a';
      c.lineWidth = 6;
      c.beginPath();
      for (const x of [-26, 0, 26]) (c.moveTo(150, 74), c.quadraticCurveTo(150 + x * 0.3, 50, 150 + x + glad, 30));
      c.stroke();
      [
        [-36, 34],
        [-22, 16],
        [0, 26],
        [18, 12],
        [36, 32],
        [-10, 48],
        [20, 48],
      ].forEach(([x, y], i) => {
        c.beginPath();
        c.ellipse(150 + x + glad, y, 15, 9, i, 0, 7);
        c.fillStyle = i % 2 ? '#3fae52' : '#55c468';
        c.fill();
        ink(c, 2.5);
      });
      const y = 178 - 92 * v;
      c.save();
      c.beginPath();
      c.moveTo(76, 78);
      c.lineTo(224, 78);
      c.lineTo(206, 186);
      c.lineTo(94, 186);
      c.closePath();
      c.clip();
      c.fillStyle = '#b5703f';
      c.fillRect(70, 70, 160, 120);
      c.fillStyle = 'rgba(47,116,234,.75)';
      c.fillRect(70, y, 160, 130);
      for (let i = 0; i < 9; i++) oval(c, 78 + i * 19, y + Math.sin(t * 8 + i) * 2, 11, 4, '#8fd9ff');
      goalLine(c, m, 70, 160, 178, 86);
      c.restore();
      c.beginPath();
      c.moveTo(76, 78);
      c.lineTo(224, 78);
      c.lineTo(206, 186);
      c.lineTo(94, 186);
      c.closePath();
      ink(c, 5);
      const mid = 178 - 92 * m.at;
      poly(
        c,
        [
          [74, mid],
          [52, mid - 12],
          [52, mid + 12],
        ],
        '#22915a',
      );
      c.save();
      c.translate(312, 62);
      c.rotate(m.done ? 0 : -0.38 + Math.sin(t * 5) * 0.03);
      box(c, -34, -26, 72, 62, 10, '#ef2d6d');
      c.beginPath();
      c.moveTo(-32, 22);
      c.lineTo(-86, -18);
      c.lineWidth = 15;
      c.strokeStyle = C.ink;
      c.stroke();
      c.lineWidth = 8;
      c.strokeStyle = '#ff6f9f';
      c.stroke();
      c.beginPath();
      c.arc(42, 4, 22, -1.3, 1.4);
      ink(c, 7);
      c.restore();
      if (!m.done)
        for (let i = 0; i < 12; i++) {
          const u = (t * 2.2 + i / 12) % 1;
          oval(c, 212 - u * 26 + (i % 3) * 5, 74 + u * 40, 4, 7, '#2f74ea');
        }
    },
    // a match dragged along the box
    pooja(c, m, v, t) {
      const g = c.createRadialGradient(210, 80, 10, 210, 80, 260);
      g.addColorStop(0, m.done ? '#ffd76a' : '#a5405f');
      g.addColorStop(1, m.done ? '#e8752c' : '#5b2150');
      c.fillStyle = g;
      c.fillRect(0, 0, PW, PH);
      for (let i = 0; i < 17; i++) oval(c, i * 27, 10 + Math.sin(i * 0.8) * 7, 11, 11, i % 2 ? '#ff8a00' : C.marigold);
      if (m.done) {
        glow(c, 210, 62, 110, 'rgba(255,245,170,.95)');
        oval(c, 210, 62 + Math.sin(t * 13) * 2, 11, 25, '#ffd84a');
        oval(c, 210, 70, 6, 13, '#ff7a1a');
      }
      c.beginPath();
      c.moveTo(150, 86);
      c.quadraticCurveTo(210, 142, 270, 86);
      c.quadraticCurveTo(210, 104, 150, 86);
      c.fillStyle = '#d99400';
      c.fill();
      ink(c, 4);
      box(c, 24, 140, 372, 40, 8, '#6b3319');
      for (let i = 0; i < 30; i++) oval(c, 34 + i * 12.4, 152 + (i % 3) * 8, 2, 2, '#a5562c');
      const x = (q) => 34 + 352 * q;
      rr(c, x(m.at - m.width / 2), 142, 352 * m.width, 36, 6, '#35b85c');
      c.save();
      c.translate(x(v), 146);
      c.rotate(0.35);
      box(c, -4, -62, 8, 60, 2, '#ffe0a6', 3);
      oval(c, 0, -2, 9, 11, C.ink);
      oval(c, 0, -2, 6.5, 8.5, '#ef2d3d');
      c.restore();
      for (let i = 0; i < 5; i++) {
        const u = (t * 4 + i / 5) % 1;
        oval(c, x(v) + Math.cos(i * 2.4) * u * 24, 148 - u * 26, 3 * (1 - u) + 1, 3 * (1 - u) + 1, '#ffe27a');
      }
    },
    // shove the door shut on all that curd
    fridge(c, m, v, t) {
      const open = m.done ? 0 : 1 - (m.hits / m.need) * 0.8,
        kick = Math.max(0, 1 - (t - (m.hitAt || -9)) * 6);
      c.fillStyle = '#1fb0a5';
      c.fillRect(0, 0, PW, PH);
      for (let i = 0; i < 11; i++) oval(c, 20 + i * 40, 24 + (i % 2) * 120, 6, 6, 'rgba(255,240,190,.3)');
      c.save();
      c.translate(kick * 7, 0);
      box(c, 196, 8, 190, 200, 14, '#f3f6fb', 5);
      box(c, 210, 22, 162, 190, 8, '#fff6cf', 3);
      if (open) glow(c, 290, 90, 130, 'rgba(255,240,150,.8)');
      for (const y of [78, 138]) rr(c, 212, y, 158, 5, 2, '#a9bace');
      const hop = kick * 9;
      box(c, 224, 42 - hop, 34, 35, 6, '#fff', 3);
      rr(c, 226, 46 - hop, 30, 9, 2, '#2768d8');
      box(c, 268, 38 - hop * 0.6, 18, 39, 5, '#7ac28a', 3);
      oval(c, 318, 62 - hop, 15, 15, C.ink);
      oval(c, 318, 62 - hop, 12, 12, '#ff5a4e');
      oval(c, 348, 64 - hop * 0.7, 12, 12, C.ink);
      oval(c, 348, 64 - hop * 0.7, 9, 9, '#ffcf3d');
      box(c, 224, 108 - hop * 0.8, 60, 29, 8, '#ffcf5a', 3);
      box(c, 300, 100 - hop, 44, 37, 6, '#c08be0', 3);
      box(c, 228, 156 - hop * 0.5, 120, 40, 8, '#8fd9ff', 3);
      // the door swings on the left edge
      const lean = open * 26;
      if (m.done) box(c, 196, 8, 190, 200, 14, '#fff', 5);
      else {
        poly(
          c,
          [
            [200, 8],
            [200 - 150 * open, 8 - lean],
            [200 - 150 * open, 208 + lean],
            [200, 208],
          ],
          '#e3e9f2',
        );
        c.beginPath();
        c.moveTo(200, 8);
        c.lineTo(200 - 150 * open, 8 - lean);
        c.lineTo(200 - 150 * open, 208 + lean);
        c.lineTo(200, 208);
        c.closePath();
        ink(c, 5);
        rr(c, 200 - 138 * open, 80, 10, 60, 5, '#7e8da3');
      }
      if (m.done) {
        rr(c, 212, 70, 12, 70, 5, '#7e8da3');
        box(c, 290, 50, 40, 30, 4, C.marigold, 3);
      }
      c.restore();
      if (!m.done) {
        const x = 26 - (1 - open) * 20 + kick * 26;
        box(c, x - 60, 92, 84, 34, 14, C.marigold, 4);
        oval(c, x + 34, 109, 21, 21, C.ink);
        oval(c, x + 34, 109, 17, 17, '#c98255');
      }
      if (kick > 0.3) burst(c, 84, 108, kick);
    },
    // the plug comes out a bit with every pull
    iron(c, m, v, t) {
      c.fillStyle = '#f59db5';
      c.fillRect(0, 0, PW, PH);
      const out = m.done ? 1 : m.hits / m.need,
        kick = Math.max(0, 1 - (t - (m.hitAt || -9)) * 6);
      box(c, 24, 48, 92, 92, 14, '#fff', 5);
      for (const y of [80, 108]) rr(c, 82, y - 5, 18, 10, 3, C.ink);
      oval(c, 52, 94, 7, 7, m.done ? '#b9aeb6' : '#ff3b4e');
      const x = 104 + out * 46 + kick * 14;
      c.beginPath();
      c.moveTo(x + 66, 94);
      c.bezierCurveTo(x + 110, 94, 220 + kick * 30, 176, 268, 150);
      ink(c, 11);
      c.lineWidth = 5;
      c.strokeStyle = '#5b4a6b';
      c.stroke();
      if (!m.done) for (const y of [80, 108]) rr(c, x - 22, y - 3.5, 26, 7, 2, '#c3cddd');
      box(c, x, 64, 66, 60, 14, '#3b2c49', 4);
      if (!m.done && out > 0.3)
        for (let i = 0; i < 4; i++) {
          const a = t * 30 + i * 1.6;
          poly(
            c,
            [
              [x - 8, 94],
              [x - 14 + Math.cos(a) * 16, 94 + Math.sin(a) * 20],
              [x - 2, 90],
            ],
            '#ffe27a',
          );
        }
      box(c, 232, 158, 200, 16, 8, '#7fe0d4', 4);
      c.beginPath();
      c.moveTo(268, 156);
      c.quadraticCurveTo(278, 96, 340, 98);
      c.lineTo(384, 98);
      c.lineTo(394, 156);
      c.closePath();
      c.fillStyle = C.coral;
      c.fill();
      ink(c, 5);
      c.beginPath();
      c.moveTo(302, 104);
      c.quadraticCurveTo(334, 48, 384, 98);
      ink(c, 12);
      if (!m.done)
        for (let i = 0; i < 5; i++) {
          const u = (t * 0.7 + i / 5) % 1;
          oval(
            c,
            300 + i * 18 + Math.sin(u * 6 + i) * 10,
            150 - u * 130,
            9 + u * 16,
            8 + u * 13,
            `rgba(80,60,100,${0.5 * (1 - u)})`,
          );
        }
    },
    // the tap turns, the water thins
    washroom(c, m, v, t) {
      c.fillStyle = '#97dcea';
      c.fillRect(0, 0, PW, PH);
      c.strokeStyle = 'rgba(255,255,255,.6)';
      c.lineWidth = 2;
      c.beginPath();
      for (let i = 0; i < 11; i++) (c.moveTo(i * 42, 0), c.lineTo(i * 42, PH));
      for (let i = 0; i < 6; i++) (c.moveTo(0, i * 38), c.lineTo(PW, i * 38));
      c.stroke();
      const left = m.done ? 0 : 1 - m.hits / (m.need + 1),
        kick = Math.max(0, 1 - (t - (m.hitAt || -9)) * 5);
      if (left) {
        const w = 8 + 32 * left;
        rr(c, 262 - w / 2, 84, w, 100, 5, '#2f8fd8');
        rr(c, 262 - w / 4, 84, w / 3, 100, 3, '#bfeefb');
        for (let i = 0; i < 12 * left; i++) {
          const u = (t * 2 + i / 9) % 1;
          oval(c, 262 + (i - 5) * 15 * u, 170 - Math.sin(u * 3.1) * 44, 4, 6, '#2f8fd8');
        }
      }
      box(c, 120, 170, 290, 50, 24, '#fff', 5);
      c.beginPath();
      c.moveTo(-10, 66);
      c.lineTo(238, 66);
      c.quadraticCurveTo(262, 66, 262, 88);
      ink(c, 44);
      c.lineWidth = 34;
      c.strokeStyle = '#c3cddd';
      c.stroke();
      c.lineWidth = 8;
      c.strokeStyle = '#eef3f9';
      c.stroke();
      c.save();
      c.translate(150, 52);
      c.rotate((m.hits + (m.done ? 1 : 0)) * 0.9 - kick * 0.7);
      for (let i = 0; i < 4; i++) {
        c.rotate(1.571);
        box(c, 8, -9, 40, 18, 9, '#ef2d6d', 4);
      }
      oval(c, 0, 0, 19, 19, C.ink);
      oval(c, 0, 0, 15, 15, '#ffcf3d');
      c.restore();
      if (kick > 0.3) burst(c, 150, 52, kick);
      if (m.done && t % 1.4 < 0.7) oval(c, 262, 100 + (t % 1.4) * 90, 5, 8, '#2f8fd8');
    },
    // short pictures, because the answers need the room below
    sofa(c, m, v, t) {
      c.fillStyle = '#5a6ace';
      c.fillRect(0, 0, PW, 104);
      for (let i = 1; i < 4; i++) {
        c.beginPath();
        c.arc(62, 60, 40 + ((t * 40 + i * 26) % 78), 0, 7);
        c.strokeStyle = 'rgba(255,255,255,.25)';
        c.lineWidth = 4;
        c.stroke();
      }
      oval(c, 62, 54, 44, 44, C.ink);
      oval(c, 62, 54, 40, 40, C.marigold);
      c.save();
      c.beginPath();
      c.arc(62, 54, 40, 0, 7);
      c.clip();
      c.translate(62, 160);
      c.scale(0.76, 0.76);
      Art.person(
        c,
        {
          x: 0,
          y: 0,
          dir: 'down',
          walk: 0,
          carry: [],
          mood: m.done ? 'happy' : m.wait > 0 ? 'panic' : 'calm',
          amma: true,
        },
        { t },
      );
      c.restore();
      rr(c, 118, 20, 286, 64, 18, '#ffe27a');
      poly(
        c,
        [
          [122, 44],
          [104, 54],
          [122, 62],
        ],
        '#ffe27a',
      );
      text(c, m.prompt, 261, 53, 24, C.ink, { max: 266 });
    },
    table(c, m, v, t) {
      c.fillStyle = '#e09a63';
      c.fillRect(0, 0, PW, 104);
      box(c, 40, 8, 340, 104, 10, '#3b2c49', 4);
      rr(c, 52, 18, 316, 90, 4, '#dff3ff');
      rr(c, 52, 18, 316, 18, 4, '#2768d8');
      const code = m.prompt.replace(/\D/g, '');
      [...code].forEach((d, i) => {
        const x = 122 + i * 48;
        rr(c, x, 46 + Math.sin(t * 5 + i) * 2, 38, 48, 8, '#fff');
        text(c, d, x + 19, 72 + Math.sin(t * 5 + i) * 2, 34, C.pink);
      });
      text(c, 'Your OTP', 62, 28, 13, '#fff', { align: 'left' });
    },
  };
  function burst(c, x, y, k) {
    c.save();
    c.translate(x, y);
    for (let i = 0; i < 8; i++) {
      c.rotate(0.785);
      rr(c, 30 + (1 - k) * 34, -4, 20, 8, 4, '#ffcf3d');
    }
    c.restore();
  }

  root.Chores = {
    draw(c, m, v, t) {
      PICTURES[m.spot](c, m, m.done ? m.at : v, t);
    },
    PW,
    PH,
  };
})(this);
