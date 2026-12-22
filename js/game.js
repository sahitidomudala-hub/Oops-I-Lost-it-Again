(function () {
  'use strict';
  const TITLE = 'Oops, I Lost It Again';
  const { ITEMS, CHORES, WHERE, AMMA } = Logic;
  const { W, H, HOME, ROOMS, roomAt, C, SPOTS, SOLID, rr, oval, poly, text, wrap, item } = Art;
  const canvas = document.getElementById('game'),
    ctx = canvas.getContext('2d');

  // ---------- state ----------
  let mode = 'title',
    T = 0,
    modeT = 0,
    day = null,
    history = [],
    seed = 0;
  let player,
    path = [],
    goal = null,
    keys = {},
    buttons = [],
    mouse = { x: -99, y: -99 };
  let mini = null,
    says = [],
    toast = null,
    tapeState = null,
    copied = 0,
    endless = false,
    daily = true,
    bits = [];
  let point = null; // last place the player pointed, for the CCTV
  let introDone = false;
  let best = 0;
  try {
    best = +localStorage.getItem('oops-best') || 0;
  } catch (e) {}

  // Everyone who presses Play today gets the same three mornings, so results can be compared.
  const today = new Date();
  const DAILY_SEED = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();

  const setMode = (m) => {
    mode = m;
    modeT = 0;
  };
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const dist = (a, b, x, y) => Math.hypot(a - x, b - y);

  function newPlayer(x, y) {
    return {
      x,
      y,
      dir: 'down',
      moving: false,
      walk: 0,
      carry: [],
      busy: false,
      mood: 'calm',
      specs: false,
      pace: 0,
      lean: 0,
    };
  }

  // After each day Amma studies the log and plans the next one while you watch the CCTV.
  let idea = null;
  function askForPlan() {
    const n = day.plan.n + 1,
      mine = [...history, day];
    idea = { forDay: n, waiting: Amma.online };
    const days = mine.map((d) => ({
      name: d.name,
      caught: d.caught,
      drops: d.drops.map((x) => ({
        item: x.item,
        chore: x.chore,
        said: x.said,
        busy: x.alerts > 0,
        found: !!x.taken,
        passed: x.passed,
      })),
    }));
    Amma.plan(days, Logic.DAYS[(n - 1) % 7]).then((p) => {
      if (!idea || idea.forDay !== n || mine[0] !== (history[0] || day)) return;
      idea = p.failed ? { forDay: n } : { ...p, forDay: n };
      // Still reading the card? Then today can still change.
      if (idea.say && mode === 'card' && day.plan.n === n)
        ((day.plan = Logic.applyPlan(day.plan, idea)), (day.queue = day.plan.queue.slice()));
    });
  }

  function openDay(n) {
    const rand = Logic.rng(seed + n * 7919),
      plan = Logic.applyPlan(Logic.dayPlan(n, rand), idea && idea.forDay === n ? idea : null);
    day = {
      plan,
      rand,
      name: plan.name,
      total: plan.items.length,
      queue: plan.queue.slice(),
      alerts: [],
      placed: [],
      drops: [],
      tape: [],
      path: [],
      left: plan.rush,
      gap: 0.6,
      spawned: 0,
      missed: 0,
      choresDone: 0,
      noticed: 0,
      banked: 0,
      collected: 0,
      checks: {},
      wrong: 0,
      mutters: 0,
      calls: 0,
      hint: null,
      clues: {},
      lead: null,
      sayWait: 0,
      retraced: false,
      ghost: null,
      hold: {},
      got: {},
      moved: {},
      caught: false,
      secondsLeft: 0,
      searchMax: 0,
      looking: null,
      tapeT: 0,
    };
    player = newPlayer(2225, 600);
    player.bag = day.plan.items.includes('id');
    puffs = [];
    camTo(player, NEAR, true);
    path = [];
    goal = null;
    mini = null;
    says = [];
    toast = null;
    // Monday has no card. It starts in the middle of the mess, with your keys safely in your hand.
    if (n > 1) return setMode('card');
    player = newPlayer(1690, 600);
    for (const it of plan.start) {
      player.carry.push(it);
      day.hold[it] = T;
    }
    camTo(player, NEAR, true);
    setMode('rush');
    pop('Monday!', '#ffcf3d');
    speak('Keys in hand. Today I lose nothing.', 2.6);
  }

  // ---------- camera ----------
  const NEAR = 1.25; // close enough for one room to fill the screen
  let cam = { vx: 0, vy: 0, z: 1.08, x: 640, y: 360 },
    puffs = [];
  // Ease the camera towards a point. `now` jumps straight there.
  function camTo(p, z, now, dt = 0.016) {
    const k = now ? 1 : 1 - Math.exp(-dt * 4.6);
    cam.x += (p.x - cam.x) * k;
    // near the back wall you see the wall, further in you see the whole floor
    cam.y += ((p.y - 266) * 0.82 + H / z / 2 - cam.y) * k;
    cam.z += (z - cam.z) * (now ? 1 : 1 - Math.exp(-dt * 3.4));
    Object.assign(cam, aim(cam.x, cam.y, cam.z));
    // stay in step with the edges, so it never sticks when you turn round
    cam.x = cam.vx + W / cam.z / 2;
    cam.y = cam.vy + H / cam.z / 2;
  }
  const toScreen = (x, y) => [(x - cam.vx) * cam.z, (y - cam.vy) * cam.z];
  const toHome = (m) => ({ x: m.x / cam.z + cam.vx, y: m.y / cam.z + cam.vy });
  function follow(dt) {
    puffs = puffs.filter((q) => (q.t += dt) < 0.5);
    if (mode === 'rush' || mode === 'search') {
      const ghost = day.ghost && !player.moving && day.tape[Math.min(day.tape.length - 1, Math.floor(day.ghost.i))];
      if (ghost) return camTo(ghost, NEAR, false, dt * 1.6);
      // look where you are going
      const end = path.length
          ? path[path.length - 1][0]
          : player.x + ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 300,
        ahead = Math.max(-230, Math.min(230, (end - player.x) * 0.5));
      camTo({ x: player.x + ahead, y: player.y }, mini ? 1.5 : day.looking ? 1.42 : NEAR, false, dt);
    } else if (mode === 'cab' || mode === 'out') camTo(player, NEAR, false, dt);
  }

  // ---------- walking ----------
  const CELL = 20,
    GW = HOME / CELL,
    GH = H / CELL;
  const blocked = (x, y) =>
    y < 256 ||
    y > 702 ||
    x < 24 ||
    x > HOME - 24 ||
    SOLID.some(([a, b, w, h]) => x > a - 16 && x < a + w + 16 && y > b - 2 && y < b + h + 12);
  const wall = new Uint8Array(GW * GH);
  for (let j = 0; j < GH; j++)
    for (let i = 0; i < GW; i++) wall[j * GW + i] = blocked(i * CELL + 10, j * CELL + 10) ? 1 : 0;
  function nearestFree(x, y) {
    let bestC = null,
      bd = 1e9;
    for (let j = 0; j < GH; j++)
      for (let i = 0; i < GW; i++)
        if (!wall[j * GW + i]) {
          const d = dist(i * CELL + 10, j * CELL + 10, x, y);
          if (d < bd) {
            bd = d;
            bestC = [i, j];
          }
        }
    return bestC;
  }
  function clear(ax, ay, bx, by) {
    const n = Math.ceil(dist(ax, ay, bx, by) / 8);
    for (let i = 1; i < n; i++) if (blocked(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n)) return false;
    return true;
  }
  function route(ax, ay, bx, by) {
    if (clear(ax, ay, bx, by) && !blocked(bx, by)) return [[bx, by]];
    const s = nearestFree(ax, ay),
      e = nearestFree(bx, by),
      from = new Int32Array(GW * GH).fill(-1),
      cost = new Float32Array(GW * GH).fill(1e9);
    const si = s[1] * GW + s[0],
      ei = e[1] * GW + e[0],
      open = [si];
    cost[si] = 0;
    while (open.length) {
      let k = 0;
      for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[k]]) k = i;
      const at = open.splice(k, 1)[0];
      if (at === ei) break;
      const x = at % GW,
        y = (at / GW) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx,
            ny = y + dy;
          if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
          const ni = ny * GW + nx;
          if (wall[ni] || (dx && dy && (wall[y * GW + nx] || wall[ny * GW + x]))) continue;
          const nc = cost[at] + (dx && dy ? 1.42 : 1);
          if (nc < cost[ni]) {
            cost[ni] = nc;
            from[ni] = at;
            if (!open.includes(ni)) open.push(ni);
          }
        }
    }
    const pts = [[bx, by]];
    for (let at = ei; at !== -1 && at !== si; at = from[at])
      pts.unshift([(at % GW) * CELL + 10, ((at / GW) | 0) * CELL + 10]);
    const out = [];
    let cx = ax,
      cy = ay,
      i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !clear(cx, cy, pts[j][0], pts[j][1])) j--;
      out.push(pts[j]);
      [cx, cy] = pts[j];
      i = j + 1;
    }
    return out;
  }
  function walkTo(x, y, spot) {
    if (blocked(x, y) && !spot) {
      const n = nearestFree(x, y);
      x = n[0] * CELL + 10;
      y = n[1] * CELL + 10;
    }
    path = route(player.x, player.y, x, y);
    goal = spot || null;
  }
  function move(dt) {
    let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0),
      dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0),
      going = !mini && !day.looking && (dx || dy || path.length);
    // you pick up speed as you go, and slow down on the last steps
    const last = path.length === 1 ? dist(...path[0], player.x, player.y) : 999;
    player.pace = going ? Math.min(1, player.pace + dt * 2.4) : Math.max(0, player.pace - dt * 6);
    if (path.length && last < 110) player.pace = Math.min(player.pace, 0.35 + last / 170);
    const sp = (380 + 400 * player.pace) * dt;
    player.moving = false;
    player.lean *= Math.max(0, 1 - dt * 9);
    if (!going) return;
    if (dx || dy) {
      path = [];
      goal = null;
      const l = Math.hypot(dx, dy);
      dx /= l;
      dy /= l;
      const nx = player.x + dx * sp,
        ny = player.y + dy * sp;
      if (!blocked(nx, player.y)) player.x = nx;
      if (!blocked(player.x, ny)) player.y = ny;
      player.moving = true;
    } else if (path.length) {
      const [px, py] = path[0],
        d = dist(px, py, player.x, player.y);
      dx = (px - player.x) / (d || 1);
      dy = (py - player.y) / (d || 1);
      if (d <= sp) {
        player.x = px;
        player.y = py;
        path.shift();
      } else {
        player.x += dx * sp;
        player.y += dy * sp;
      }
      player.moving = true;
    }
    if (player.moving) {
      if (Math.abs(dx) > Math.abs(dy) * 0.8) player.dir = dx > 0 ? 'right' : 'left';
      else if (dx || dy) player.dir = dy > 0 ? 'down' : 'up';
      const b = Math.floor(player.walk * 4.2);
      player.walk += dt * (0.85 + player.pace * 0.4);
      player.lean += (dx * 0.17 * player.pace - player.lean) * Math.min(1, dt * 9);
      if (Math.floor(player.walk * 4.2) !== b) {
        Sound.play('step');
        if (player.pace > 0.6) puffs.push({ x: player.x - dx * 18, y: player.y + 2, t: 0 });
      }
    }
  }
  function nearSpot(r = 52) {
    let b = null,
      bd = r;
    for (const k in SPOTS) {
      const d = dist(SPOTS[k].stand[0], SPOTS[k].stand[1], player.x, player.y);
      if (d < bd) {
        bd = d;
        b = k;
      }
    }
    return b;
  }

  // ---------- rush ----------
  function speak(s, secs = 1.8) {
    says = [{ s, left: secs }];
  }
  function note(s, secs = 2.4) {
    toast = { s, left: secs };
  }

  function putDown(spot, chore) {
    // Glasses can go up on your head, and the ID card into the bag you are wearing.
    let i = player.carry.findIndex((k) => Logic.WORN[k]);
    const onMe = i >= 0 && (day.plan.n <= 3 || day.rand() < 0.5);
    if (!onMe) i = 0;
    const it = player.carry.splice(i, 1)[0],
      at = onMe ? Logic.WORN[it] : spot;
    const d = {
      item: it,
      spot: at,
      where: at,
      chore,
      held: T - day.hold[it],
      alerts: day.alerts.length,
      said: false,
      sight: 0,
      passed: 0,
      focus: point && toHome(point),
      frame: day.tape.length,
      pop: 0,
      x: player.x,
      y: player.y,
      clock: clockNow(),
      slot: day.placed.filter((p) => p.spot === at).length,
    };
    day.placed.push(d);
    day.drops.push(d);
    if (at === 'head') player.specs = true;
    if (at === 'bag') player.bagged = true;
    Sound.play('tok');
  }
  // Later in the week you also pick old things back up without noticing, and carry them off.
  function pickBackUp(spot) {
    const p = day.placed.find((q) => q.spot === spot && q !== day.drops[day.drops.length - 1]);
    if (!p) return;
    day.placed.splice(day.placed.indexOf(p), 1);
    day.drops.splice(day.drops.indexOf(p), 1);
    if (p.said) day.noticed--;
    day.moved[p.item] = true;
    day.hold[p.item] = T;
    player.carry.push(p.item);
    Sound.play('step');
  }
  function startMini(spot) {
    const g = CHORES[spot];
    mini = { spot, type: g.game, prompt: g.prompt, t: 0, wait: 0, done: 0, hits: 0, dropped: false };
    player.busy = true;
    player.dir = 'up';
    path = [];
    goal = null;
    says = [];
    toast = null;
    const swap = (right, wrong) => {
      mini.options = Logic.shuffle([right, ...wrong], day.rand);
      mini.right = right;
    };
    if (g.game === 'needle') {
      mini.at = 0.35 + day.rand() * 0.4;
      mini.width = Math.max(0.2, 0.34 - day.plan.n * 0.02);
    }
    if (g.game === 'mash') mini.need = 4;
    if (g.game === 'amma') {
      const c = day.plan.idea && day.plan.idea.call,
        q =
          day.plan.n === 1
            ? Logic.FIRST_CALL
            : c
              ? [c.question, c.right, c.wrong]
              : AMMA[Math.floor(day.rand() * AMMA.length)];
      mini.prompt = q[0];
      swap(q[1], q[2]);
    }
    if (g.game === 'otp') {
      const n = () => String(1000 + Math.floor(day.rand() * 9000));
      const a = n();
      let b = a.slice(0, 2) + a[3] + a[2];
      if (b === a) b = a.slice(0, 3) + ((+a[3] + 1) % 10);
      mini.prompt = `Your OTP is ${a}`;
      swap(a, [b, n()]);
    }
  }
  function tapMini(choice) {
    if (!mini || mini.done || mini.wait > 0 || mini.t < 0.15) return;
    let ok = false;
    if (mini.type === 'needle') ok = Math.abs(needle() - mini.at) < mini.width / 2;
    else if (mini.type === 'mash') {
      mini.hits++;
      mini.hitAt = T;
      shake = 0.12;
      Sound.play('hit');
      if (mini.hits < mini.need) return;
      ok = true;
    } else {
      if (choice == null) return;
      ok = mini.options[choice] === mini.right;
      mini.picked = choice;
    }
    if (ok) {
      mini.done = 0.01;
      if (mini.type === 'amma') speak(mini.right, 1.4);
      Sound.play('good');
    } else {
      mini.wait = 0.55;
      Sound.play('bad');
    }
  }
  const needle = () => {
    const p = (mini.t * 0.58) % 2;
    return p < 1 ? p : 2 - p;
  };

  function sayIt() {
    if (!day || !day.plan.can.say || mode !== 'rush' || day.sayWait > 0) return;
    const d =
      day.placed.find((p) => !p.said && Logic.worn(p.spot)) ||
      day.placed.find((p) => !p.said && dist(...SPOTS[p.spot].stand, player.x, player.y) < 120);
    if (d) {
      d.said = true;
      day.noticed++;
      speak(`${cap(ITEMS[d.item].name)}, ${WHERE[d.spot].replace('your own', 'my own')}!`, 1.7);
      Sound.play('say');
      day.sayWait = 0.4;
    } else {
      day.mutters++;
      day.sayWait = 1.5;
      speak('Talking to myself. Great.', 1.3);
      Sound.play('empty');
      note('Nothing put down here. 1 second later.', 1.5);
    }
  }
  function arrive(spot) {
    if (spot === 'bowl' && day.plan.can.bowl && player.carry.length) {
      for (const it of player.carry) {
        day.banked++;
        day.noticed++;
        day.got[it] = 'bowl';
      }
      player.carry = [];
      Sound.play('grab');
      speak('Bowl. Always the bowl.', 1.5);
      return;
    }
    const a = day.alerts.find((q) => q.spot === spot);
    if (!a) return;
    day.alerts.splice(day.alerts.indexOf(a), 1);
    if (a.kind === 'get') {
      player.carry.push(a.item);
      day.hold[a.item] = T;
      Sound.play('grab');
      player.dir = 'up';
      speak(`Got my ${ITEMS[a.item].name}.`, 1.1);
    } else startMini(spot);
  }
  const clockNow = () => 480 + 30 * (1 - Math.max(0, day.left) / day.plan.rush);

  function updateRush(dt) {
    day.left -= dt;
    day.sayWait -= dt;
    move(dt);
    // new requests
    day.gap -= dt;
    const room = day.spawned < 2 && day.plan.n === 1 ? 1 : day.plan.together;
    if (day.queue.length && day.gap <= 0 && day.alerts.length + (mini ? 1 : 0) < room) {
      const q = day.queue.shift();
      q.max = q.left = q.kind === 'get' ? 1e6 : day.plan.ring + 2;
      q.born = T;
      day.alerts.push(q);
      day.spawned++;
      if (day.plan.n === 1 && day.spawned === 1) note('Amma is calling. Click the bubble to go and answer.', 5);
      if (day.plan.n === 1 && day.spawned === 2)
        note('Now grab your wallet for the biscuits. Follow the yellow arrow.', 5);
      day.gap = day.plan.n === 1 ? 1.5 : 1;
      Sound.play(q.spot === 'sofa' && q.kind === 'chore' ? 'amma' : 'alert');
    }
    for (const a of day.alerts.slice()) {
      a.left -= dt;
      if (a.left <= 0) {
        day.alerts.splice(day.alerts.indexOf(a), 1);
        day.missed++;
        Sound.play('miss');
        note(`Missed: ${CHORES[a.spot].ask} You'll be ${Logic.LATE_PER_MISS} seconds later.`);
      }
    }
    if (mini) {
      mini.t += dt;
      mini.wait -= dt;
      if (!mini.dropped && mini.t > 0.45) {
        mini.dropped = true;
        if (player.carry.length) putDown(mini.spot, mini.spot);
      }
      if (mini.done) {
        mini.done += dt;
        if (mini.done > 0.45 && mini.dropped) {
          if (day.plan.moves) pickBackUp(mini.spot);
          mini = null;
          player.busy = false;
          player.dir = 'down';
          day.choresDone++;
        }
      }
    } else if (!player.moving) {
      const s = goal || nearSpot(44);
      if (s && !path.length) {
        goal = null;
        arrive(s);
      }
    }
    for (const p of day.placed) {
      p.pop += dt * 5;
      p.sight += dt;
      const gap = dist(...SPOTS[p.chore].stand, player.x, player.y);
      if (gap > 230) p.left = true;
      else if (gap < 140 && p.left) {
        p.left = false;
        p.passed++;
      }
    }
    // CCTV never blinks: 20 frames a second
    day.tapeT -= dt;
    if (day.tapeT <= 0) {
      day.tapeT += 0.05;
      day.tape.push({
        x: player.x,
        y: player.y,
        dir: player.dir,
        moving: player.moving,
        walk: player.walk,
        busy: player.busy,
        carry: player.carry.slice(),
        specs: player.specs,
        bag: player.bag,
        bagged: player.bagged,
        lean: player.lean,
        focus: point && toHome(point),
        placed: day.placed.map((p) => ({ item: p.item, spot: p.spot, slot: p.slot, pop: p.pop })),
        clock: clockNow(),
        alerts: day.alerts.map((a) => ({ spot: a.spot })),
      });
    }
    Sound.music(true, day.left < 12 ? 1.35 : 1.1);
    const over = !day.queue.length && !day.alerts.length && !mini;
    if (day.left <= 0 || over) {
      if (day.left > 0) day.left = 0;
      for (const a of day.alerts) if (a.kind === 'chore') day.missed++;
      mini = null;
      cabHere();
    }
  }
  function cabHere() {
    player.busy = false;
    player.moving = false;
    path = [];
    goal = null;
    says = [];
    toast = null;
    // Pickups you never reached are still sitting where they were.
    for (const it of day.plan.items)
      if (!day.got[it] && !player.carry.includes(it) && !day.placed.some((p) => p.item === it))
        day.placed.push({ item: it, spot: ITEMS[it].from, slot: 0, pop: 9, never: true, seen: true });
    day.alerts = [];
    day.searchMax = day.searchLeft = Logic.searchTime(day.plan, day.missed, day.mutters);
    for (const it of player.carry) day.got[it] = 'hand';
    for (const it in day.got) if (day.got[it]) day.collected++;
    player.carry = [];
    Sound.music(false);
    Sound.play('horn');
    setMode('cab');
  }

  // ---------- search ----------
  const EMPTY = {
    door: ['Just the door.'],
    bowl: ['Empty. Judging me.', 'Still empty. Still judging.'],
    fridge: ['Curd. More curd. Ancestral curd.', 'A lemon older than my job.'],
    stove: ['Just milk, acting innocent.', 'Chai. No answers. Only chai.'],
    washer: ['One sock. The other one left me.', 'My white shirt. It is pink now.'],
    desk: ['47 open tabs. Like my brain.', 'Nine pens. Zero ink.'],
    pooja: ['God saw where I put it. God won’t say.', 'Only incense. And guilt.'],
    wardrobe: ['The chair pile sends its regards.', 'Nothing to wear. Nothing to find.'],
    plant: ['Mud. I am digging in mud.', 'The tulsi is doing better than me.'],
    table: ['Yesterday’s news. Like me.', 'Crumbs. I had a snack?'],
    sofa: ['A biscuit from 2023. Tempting.', 'Two rupees! I’m rich! And late!'],
    iron: ['One warm shirt. One warm panic.', 'Only wrinkles. Same.'],
    shelf: ['Books I bought to feel smart.', 'A bookmark on page 4.'],
    bed: ['Under the bed: dust and regret.', 'Five minutes of sleep? No. NO.'],
    washroom: ['Four empty shampoos. A museum.', 'My face. Not helpful.'],
  };
  const remaining = () => day.placed.filter((p) => !p.taken);
  function look(spot) {
    day.looking = { spot, t: 0 };
    player.dir = 'up';
    path = [];
    goal = null;
    player.busy = true;
  }
  function take(list) {
    for (const p of list) {
      p.taken = true;
      day.collected++;
      day.got[p.item] = 'found';
    }
    Sound.play('found');
    pop('Found!', '#ffcf3d', list[0].item);
    player.mood = 'happy';
    burst(...toScreen(player.x, player.y - 110), 18, 420, 330);
  }
  function patSelf() {
    const p = remaining().find((q) => Logic.worn(q.spot));
    if (p) {
      take([p]);
      const bag = p.spot === 'bag';
      if (bag) player.bagged = false;
      else player.specs = false;
      speak(bag ? 'It was in my BAG?!' : 'They were on my HEAD?!', 2.4);
    } else {
      speak('Pockets? Pyjamas have no pockets.', 1.4);
      Sound.play('empty');
    }
  }
  function finishLook(spot) {
    day.looking = null;
    player.busy = false;
    const here = remaining().filter((p) => p.spot === spot);
    if (here.length) {
      take(here);
      speak(`${cap(ITEMS[here[0].item].name)}! ${cap(WHERE[spot])}!`);
      return;
    }
    if (spot === 'door') {
      if (!remaining().length) return leave(true);
      speak(`Can't go without ${remaining().length} more.`, 1.6);
      Sound.play('empty');
      return;
    }
    day.checks[spot] = (day.checks[spot] || 0) + 1;
    day.wrong++;
    player.mood = 'panic';
    Sound.play('empty');
    const e = EMPTY[spot];
    speak(e[(day.checks[spot] - 1) % e.length], 1.5);
  }
  function retrace() {
    if (mode !== 'search' || day.retraced) return;
    day.retraced = true;
    day.ghost = { i: 0 };
    note('Following yourself. You stopped at each glowing step.', 4);
    Sound.play('tape');
  }
  // Her hint is about one lost thing. The log says where it is, so each hint can rule out rooms.
  function clueFrom(it, asked) {
    // If you named the thing yourself, the clue is about that.
    const named = remaining().find((q) => asked.toLowerCase().includes(ITEMS[q.item].name.toLowerCase()));
    const p = named || remaining().find((q) => q.item === it) || remaining()[0];
    if (!p) return '';
    const before = day.clues[p.item] || ROOMS.map((q) => q.id),
      truth = Logic.worn(p.spot) ? null : roomAt(SPOTS[p.spot].stand[0]).id,
      after = Logic.narrow(before, truth, day.rand),
      names = (list) => ROOMS.filter((q) => list.includes(q.id)).map((q) => q.name.toLowerCase());
    day.clues[p.item] = after;
    day.lead = p.item;
    const thing = `${ITEMS[p.item].name}`;
    if (!after.length) return `Clue: your ${thing} ${MANY.includes(p.item) ? 'are' : 'is'} not in any room!`;
    const out = names(before.filter((q) => !after.includes(q)));
    if (after.length === 1) return `Clue: your ${thing} must be in the ${names(after)[0]}!`;
    return `Clue: your ${thing} ${MANY.includes(p.item) ? 'are' : 'is'} not in the ${out.join(', ').replace(/, ([^,]*)$/, ' or $1')}.`;
  }
  const MANY = ['keys', 'buds', 'specs', 'biscuits'];
  function callAmma() {
    if (mode !== 'search' || day.looking || !remaining().length || Amma.onCall) return;
    if (!Amma.online) return retrace();
    path = [];
    goal = null;
    keys = {};
    Sound.music(false);
    Sound.play('amma');
    Amma.open({
      missing: remaining().map((p) => ({
        item: p.item,
        name: ITEMS[p.item].name,
        many: MANY.includes(p.item),
        spot: p.spot,
        chore: p.chore,
        sight: p.sight,
        passed: p.passed,
      })),
      habits: history.map((d) => `${d.name}: noticed ${d.noticed} of ${Logic.chances(d)} put-downs`).join('; '),
      onAnswer: (a) => {
        day.calls++;
        day.hint = a;
        return clueFrom(a.item, a.heard || '');
      },
      onClose: () => {
        canvas.focus();
        if (day.hint) {
          pop('Clue!', '#8fdca6', day.lead);
          Sound.play('freeze');
        }
        if (day.hint) note(`Amma: “${day.hint.say}”`, 12);
      },
    });
  }
  function updateSearch(dt) {
    if (Amma.onCall) return; // the cab waits while you're on the phone
    const before = Math.ceil(day.searchLeft);
    day.searchLeft -= dt;
    if (day.searchLeft < 8 && Math.ceil(day.searchLeft) !== before) Sound.play('tick');
    move(dt);
    if (day.searchLeft < 7 && player.mood !== 'happy') player.mood = 'panic';
    if (day.looking) {
      day.looking.t += dt;
      if (day.looking.t > 0.42) finishLook(day.looking.spot);
    } else if (goal && !path.length) look(goal);
    const left = remaining();
    if (left.length && left.every((p) => Logic.worn(p.spot))) {
      day.headWait = (day.headWait || 0) + dt;
      if (day.headWait > 3.5 && !toast) note('You have looked everywhere except on yourself. Click yourself.', 5);
    }
    if (day.ghost) {
      day.ghost.i += dt * (day.tape.length / 5);
      if (day.ghost.i >= day.tape.length) day.ghost = null;
    }
    Sound.music(true, day.searchLeft < 8 ? 1.8 : 1.5);
    if (mode === 'search' && day.searchLeft <= 0) leave(false);
  }
  function leave(caught) {
    day.caught = caught;
    day.secondsLeft = day.searchMax === Infinity ? 0 : Math.max(0, day.searchLeft);
    player.busy = false;
    day.looking = null;
    path = [];
    Sound.music(false);
    Sound.play(caught ? 'win' : 'lose');
    day.score = Logic.score(day);
    askForPlan();
    says = [];
    toast = null;
    player.mood = caught ? 'happy' : 'panic';
    setMode('out');
    if (caught) {
      day.stars = 1;
      burst(220, 300, 60, 700, 620);
      burst(1060, 300, 60, 700, 620);
    }
  }

  // ---------- CCTV ----------
  function startTape() {
    const clips = day.drops
      .slice()
      .sort((a, b) => a.said - b.said || !!a.taken - !!b.taken)
      .slice(0, 4)
      .sort((a, b) => Logic.worn(a.spot) - Logic.worn(b.spot) || a.frame - b.frame);
    if (!clips.length) return showResult();
    tapeState = { clips, i: 0, t: 0, frozen: false };
    Sound.play('tape');
    setMode('tape');
  }
  const CLIP = 3.2,
    FREEZE = 3;
  function nextClip() {
    tapeState.i++;
    tapeState.t = 0;
    tapeState.frozen = false;
    if (tapeState.i >= tapeState.clips.length) showResult();
    else Sound.play('tape');
  }
  function updateTape(dt) {
    tapeState.t += dt;
    if (!tapeState.frozen && tapeState.t > CLIP) {
      tapeState.frozen = true;
      Sound.play('freeze');
    }
    if (tapeState.t > CLIP + FREEZE) nextClip();
  }
  function showResult() {
    const prev = history[history.length - 1];
    day.insight = Logic.insight(day, prev);
    history.push(day);
    const sum = history.reduce((s, d) => s + d.score, 0);
    if (sum > best) {
      best = sum;
      try {
        localStorage.setItem('oops-best', best);
      } catch (e) {}
    }
    setMode('result');
  }
  function next() {
    if (day.plan.n === 3 && !endless) return goHome();
    if (endless && !day.caught) return setMode('report');
    openDay(day.plan.n + 1);
  }
  function restart(useDaily) {
    history = [];
    idea = null;
    endless = false;
    daily = useDaily;
    seed = useDaily ? DAILY_SEED : Math.floor(Math.random() * 1e9);
    openDay(1);
  }

  // ---------- sparkles and confetti ----------
  function burst(x, y, n, spread, lift) {
    const colours = [C.marigold, C.pink, '#2768d8', '#35b85c', '#fff'];
    for (let i = 0; i < n; i++)
      bits.push({
        x,
        y,
        vx: (Math.random() - 0.5) * spread,
        vy: -Math.random() * lift - 60,
        spin: Math.random() * 9,
        size: 5 + Math.random() * 7,
        life: 1 + Math.random() * 0.8,
        colour: colours[i % 5],
      });
  }
  // Big words that jump out when something happens.
  let pops = [],
    shake = 0;
  function pop(s, fill, it) {
    // big words stay clear of what you are saying
    const bubble = toScreen(player.x, player.y - 205)[1];
    pops = [{ s, fill, it, t: 0, y: bubble < 330 ? 535 : 200 }];
    shake = 0.3;
  }
  function drawPops() {
    for (const p of pops) {
      const k = Math.min(1, p.t * 7),
        size = 104 * (1.5 - 0.5 * k),
        y = p.y - Math.max(0, p.t - 0.9) * 260;
      ctx.globalAlpha = Math.min(1, (1.35 - p.t) * 4);
      for (let i = 0; i < 14; i++) {
        const a = i * 0.449 + p.t * 0.6,
          d = 190 + p.t * 130;
        rr(ctx, 640 + Math.cos(a) * d * 1.7 - 5, y + Math.sin(a) * d * 0.62 - 5, 11, 11, 3, i % 2 ? '#ffcf3d' : '#fff');
      }
      sign(p.s, 640 + (p.it ? 60 : 0), y, size, p.fill, { tilt: -0.05 });
      if (p.it) {
        ctx.font = `800 ${size}px ${Art.FONT}`;
        item(ctx, p.it, 640 - ctx.measureText(p.s).width / 2 - 30, y, 3.1 * (1.5 - 0.5 * k), Math.sin(p.t * 14) * 0.12);
      }
      ctx.globalAlpha = 1;
    }
  }
  function moveBits(dt) {
    shake = Math.max(0, shake - dt);
    pops = pops.filter((p) => (p.t += dt) < 1.35);
    for (const b of bits) {
      b.vy += 720 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
    }
    bits = bits.filter((b) => b.life > 0);
  }
  function drawBits() {
    for (const b of bits) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, b.life * 2);
      ctx.translate(b.x, b.y);
      ctx.rotate(b.spin + b.life * 6);
      ctx.fillStyle = b.colour;
      ctx.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
      ctx.restore();
    }
  }

  // ---------- drawing helpers ----------
  // Chunky inked lettering.
  function sign(s, x, y, size, fill, o = {}) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(o.tilt || 0);
    ctx.font = `800 ${size}px ${Art.FONT}`;
    ctx.textAlign = o.align || 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = size * 0.2;
    ctx.strokeText(s, 0, size * 0.13);
    ctx.lineWidth = size * 0.17;
    ctx.strokeText(s, 0, size * 0.04);
    ctx.fillStyle = fill;
    ctx.fillText(s, 0, size * 0.04);
    ctx.restore();
  }
  function plate(x, y, w, h, r, fill) {
    rr(ctx, x - 3, y - 3, w + 6, h + 10, r + 3, C.ink);
    rr(ctx, x, y, w, h, r, fill);
  }
  function button(x, y, w, h, label, fn, o = {}) {
    const over = mouse.x > x && mouse.x < x + w && mouse.y > y && mouse.y < y + h && !o.off;
    rr(ctx, x - 3, y - 3, w + 6, h + 11, 17, C.ink);
    rr(ctx, x, y + 5, w, h, 14, o.off ? '#b9aeb6' : o.shade || '#b81f52');
    rr(ctx, x, y + (over ? 2 : 0), w, h, 14, o.off ? '#d8d0d4' : o.fill || C.pink);
    text(ctx, label, x + w / 2, y + h / 2 + (over ? 2 : 0), o.size || 24, o.off ? '#756a78' : o.ink || '#fff', {
      max: w - 18,
    });
    if (!o.off) buttons.push({ x, y, w, h, fn });
  }
  function bubble(x, y, w, h, fill, tipX) {
    const tip = (d, tone) =>
      poly(
        ctx,
        [
          [tipX - 10 - d, y + h - 3],
          [tipX + 10 + d, y + h - 3],
          [tipX, y + h + 12 + d * 1.6],
        ],
        tone,
      );
    rr(ctx, x - 3, y - 3, w + 6, h + 6, 16, C.ink);
    tip(3.5, C.ink);
    rr(ctx, x, y, w, h, 13, fill);
    tip(0, fill);
  }
  const clampX = (x, w) => Math.max(10, Math.min(W - w - 10, x));
  function headY(spot) {
    return SPOTS[spot].box[1];
  }

  // Bubbles over what needs you. Anything out of view waits at the edge with an arrow.
  function beacon(spot, colour) {
    for (let i = 0; i < 2; i++) {
      const u = (T * 0.9 + i / 2) % 1;
      ctx.globalAlpha = (1 - u) * 0.9;
      ctx.strokeStyle = colour;
      ctx.lineWidth = 6 * (1 - u) + 2;
      ctx.beginPath();
      ctx.ellipse(spot.stand[0], spot.stand[1] + 6, 22 + u * 46, 9 + u * 18, 0, 0, 7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // Every place worth searching carries a "?". Once you've looked, or Amma has ruled the room out, it fades.
  function markers() {
    const lead = remaining().some((p) => p.item === day.lead) && day.clues[day.lead];
    for (const k in SPOTS) {
      if (k === 'door' && !remaining().some((p) => p.spot === 'door')) continue;
      const b = SPOTS[k].box,
        x = b[0] + b[2] / 2,
        y = b[1] + Math.min(b[3] * 0.5, 96) + Math.sin(T * 3 + x) * 3,
        out = lead && !lead.includes(roomAt(x).id),
        done = day.checks[k];
      ctx.globalAlpha = done || out ? 0.42 : 1;
      const size = done || out ? 13 : 19;
      oval(ctx, x, y + 2, size + 3, size + 3, C.ink);
      oval(ctx, x, y, size, size, done || out ? '#a99bb8' : lead ? '#ffcf3d' : '#fff');
      text(ctx, done ? '×' : '?', x, y + 1, size * 1.5, done || out ? '#fff' : C.pink);
      ctx.globalAlpha = 1;
    }
  }
  function drawAlerts() {
    const edge = { left: 0, right: 0 };
    for (const a of day.alerts) {
      const get = a.kind === 'get',
        s = get ? ITEMS[a.item].ask : CHORES[a.spot].ask,
        box = SPOTS[a.spot].box,
        mid = box[0] + box[2] / 2,
        [cx, top] = toScreen(mid, box[1]),
        off = cx < 30 ? 'left' : cx > W - 30 ? 'right' : null,
        fill = get ? '#ffe27a' : '#fff';
      ctx.font = `800 20px ${Art.FONT}`;
      const where = off ? roomAt(mid).name : '',
        w = Math.max(ctx.measureText(s).width, 90) + 66 + (off ? 34 : 0),
        bounce = Math.max(0, 1 - (T - a.born) * 4) * 16 + Math.sin(T * 6 + a.born) * 2,
        h = off ? 58 : 44;
      let x = clampX(cx - w / 2, w),
        y = Math.max(118, Math.min(560, top - 56)) - bounce;
      if (off) {
        x = off === 'left' ? 16 : W - w - 16;
        y = 250 + edge[off]++ * 76;
        rr(ctx, x - 3, y - 3, w + 6, h + 8, 16, C.ink);
        rr(ctx, x, y, w, h, 13, fill);
        const d = off === 'left' ? -1 : 1,
          tip = (off === 'left' ? x + 12 : x + w - 12) + (Math.sin(T * 9) * 3 + 2) * d;
        poly(
          ctx,
          [
            [tip + 6 * d, y + 29],
            [tip - 10 * d, y + 17],
            [tip - 10 * d, y + 41],
          ],
          C.pink,
        );
      } else bubble(x, y, w, h, fill, Math.max(x + 20, Math.min(x + w - 20, cx)));
      const ix = x + 27 + (off === 'left' ? 28 : 0),
        iy = y + h / 2;
      if (get) item(ctx, a.item, ix, iy, 0.92);
      else {
        const r = a.left / a.max;
        oval(ctx, ix, iy, 14, 14, '#ffd9d3');
        ctx.beginPath();
        ctx.moveTo(ix, iy);
        ctx.arc(ix, iy, 14, -Math.PI / 2, -Math.PI / 2 + r * 6.283);
        ctx.fillStyle = C.coral;
        ctx.fill();
        text(ctx, '!', ix, iy, 20, '#fff');
      }
      text(ctx, s, ix + 24, off ? y + 20 : iy, 20, C.ink, { align: 'left' });
      if (off) text(ctx, where, ix + 24, y + 42, 16, '#6d5d7d', { align: 'left', w: 600 });
      if (!mini) buttons.push({ x, y, w, h, fn: () => walkTo(...SPOTS[a.spot].stand, a.spot) });
    }
  }
  function drawSays() {
    const [px, py] = toScreen(player.x, player.y);
    for (const s of says) {
      ctx.font = `800 22px ${Art.FONT}`;
      const w = ctx.measureText(s.s).width + 34,
        over = py - 205 * cam.z - 36,
        // at the back wall there is no space above your head, so speak to the side
        beside = over < 100,
        right = px + 66 + w < W - 20,
        x = clampX(beside ? (right ? px + 66 : px - 66 - w) : px - w / 2, w),
        y = beside ? Math.max(112, over + 70) : over;
      bubble(x, y, w, 42, C.ink, Math.max(x + 18, Math.min(x + w - 18, px)));
      text(ctx, s.s, x + w / 2, y + 21, 22, '#fff');
    }
  }
  function drawMini() {
    const w = 448,
      pic = mini.options ? 104 : Chores.PH,
      h = pic + (mini.options ? 104 : 92),
      [px, py] = toScreen(player.x, player.y),
      left = px < W / 2,
      grow = Math.min(1, mini.t * 7);
    let x = left ? px + 116 : px - 116 - w;
    const y = Math.max(112, Math.min(H - h - 88, py - 170));
    x = clampX(x, w);
    if (mini.wait > 0) x += Math.sin(T * 60) * 6;
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(0.6 + 0.4 * grow, 0.6 + 0.4 * grow);
    ctx.translate(-x - w / 2, -y - h / 2);
    plate(x, y, w, h, 20, mini.done ? '#bdf0cb' : C.paper);
    ctx.save();
    ctx.translate(x + 14, y + 14);
    ctx.beginPath();
    ctx.roundRect(0, 0, 420, pic, 12);
    ctx.clip();
    Chores.draw(ctx, mini, mini.type === 'needle' ? needle() : 0, T);
    ctx.restore();
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x + 14, y + 14, 420, pic, 12);
    ctx.stroke();
    if (mini.options)
      mini.options.forEach((o, i) => {
        const bx = x + 14 + i * 143;
        button(bx, y + pic + 28, 134, 56, o, () => tapMini(i), {
          size: 20,
          fill: mini.done && mini.options[i] === mini.right ? '#35b85c' : '#2768d8',
          shade: '#1b4a9e',
        });
      });
    else {
      text(ctx, mini.done ? 'Done!' : mini.prompt, x + w / 2, y + pic + 38, 27, C.ink, { max: w - 30 });
      if (mini.type === 'mash' && !mini.done)
        for (let i = 0; i < mini.need; i++)
          oval(
            ctx,
            x + w / 2 + (i - (mini.need - 1) / 2) * 30,
            y + pic + 68,
            10,
            10,
            i < mini.hits ? C.marigold : '#dccfe2',
          );
      else if (!mini.done) text(ctx, 'Click or press Space', x + w / 2, y + pic + 68, 17, '#6d5d7d', { w: 600 });
    }
    ctx.restore();
    if (mini.done)
      sign('Done!', x + w / 2, y + pic / 2 + 14, 74 * (1 + Math.max(0, 0.25 - mini.done) * 2), '#8fdca6', {
        tilt: -0.06,
      });
    if (!mini.options) buttons.push({ x: 0, y: 0, w: W, h: H, fn: () => tapMini() });
  }
  // Ticks mean "you had it", which is not the same as "you have it".
  function checklist(x, y, size, state) {
    const gap = 52 * size;
    day.plan.items.forEach((k, i) => {
      const st = state(k, i),
        cx = x + i * gap;
      ctx.globalAlpha = st ? 1 : 0.28;
      item(ctx, k, cx, y, size);
      ctx.globalAlpha = 1;
      if (!st) return;
      const bx = cx + 16 * size,
        by = y + 14 * size;
      oval(ctx, bx, by, 10 * size, 10 * size, st === '?' ? C.coral : '#35b85c');
      if (st === '?') return text(ctx, '?', bx, by, 17 * size, '#fff');
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3 * size;
      ctx.beginPath();
      ctx.moveTo(bx - 4 * size, by);
      ctx.lineTo(bx - size, by + 3 * size);
      ctx.lineTo(bx + 4 * size, by - 4 * size);
      ctx.stroke();
    });
  }
  function hud() {
    // clock on the left, tools on the right
    const search = mode === 'search',
      left = search ? day.searchLeft : day.left,
      calm = search && day.searchMax === Infinity,
      p = calm ? 1 : search ? left / day.searchMax : left / day.plan.rush;
    plate(14, 12, 330, 46, 14, C.ink);
    if (calm) text(ctx, 'No hurry today. Look around.', 179, 36, 21, '#fff', { max: 306 });
    else if (search) {
      text(ctx, 'Cab leaves in', 30, 37, 20, '#fff', { align: 'left' });
      text(ctx, String(Math.max(0, Math.ceil(left))), 178, 37, 32, left < 8 ? '#ff8f7f' : C.marigold);
    } else {
      const m = clockNow(),
        mm = String(Math.floor(m % 60)).padStart(2, '0');
      text(ctx, `${day.name} 8:${mm === '30' ? '30' : mm}`, 30, 37, 22, '#fff', { align: 'left', max: 170 });
    }
    if (!calm) {
      rr(ctx, 210, 29, 118, 14, 7, '#5b4a6b');
      rr(ctx, 210, 29, Math.max(8, 118 * p), 14, 7, p < 0.3 ? C.coral : C.marigold);
    }
    const wide = day.plan.items.length * 52 + 16;
    plate(360, 12, wide, 46, 14, C.paper);
    ctx.save();
    ctx.translate(4, 0);
    checklist(390, 35, 1, (k) => (search ? day.got[k] && 'ok' : day.hold[k] != null && 'ok'));
    ctx.restore();
    const goal = `${day.plan.story.goal}. ${search ? (remaining().length ? `Find ${remaining().length} more.` : 'Go!') : 'Grab your things!'}`;
    ctx.font = `800 19px ${Art.FONT}`;
    rr(ctx, 11, 66, ctx.measureText(goal).width + 32, 32, 10, C.pink);
    text(ctx, goal, 27, 83, 19, '#fff', { align: 'left' });
    if (search) {
      if (Amma.online) button(1000, 12, 212, 46, 'Call Amma (E)', callAmma, { size: 21, off: !remaining().length });
      else
        button(1000, 12, 212, 46, day.retraced ? 'Steps retraced' : 'Retrace steps (R)', retrace, {
          size: 20,
          off: day.retraced,
          fill: '#2768d8',
          shade: '#1b4a9e',
        });
    } else if (day.plan.can.say)
      button(976, 12, 236, 46, 'Say it out loud (Q)', sayIt, { size: 20, off: day.sayWait > 0.5 });
    if (toast) {
      ctx.font = `600 20px ${Art.FONT}`;
      const w = ctx.measureText(toast.s).width + 40;
      rr(ctx, W / 2 - w / 2, 604, w, 38, 12, C.ink);
      text(ctx, toast.s, W / 2, 623, 20, '#fff', { w: 600 });
    }
  }
  // The six rooms along the bottom. Click one to run there. Clues cross rooms off.
  function roomBar() {
    const w = 134,
      x0 = W / 2 - (ROOMS.length * (w + 6)) / 2,
      y = 658,
      here = roomAt(player.x).id,
      search = mode === 'search',
      lead = search && remaining().some((p) => p.item === day.lead) ? day.lead : null,
      open = lead && day.clues[lead];
    plate(x0 - 9, y - 7, ROOMS.length * (w + 6) + 12, 56, 17, C.ink);
    ROOMS.forEach((q, i) => {
      const x = x0 + i * (w + 6),
        over = mouse.x > x && mouse.x < x + w && mouse.y > y && mouse.y < y + 42,
        out = open && !open.includes(q.id),
        hot = open && !out,
        ring = !search && day.alerts.some((a) => roomAt(SPOTS[a.spot].stand[0]).id === q.id);
      rr(ctx, x, y, w, 42, 11, out ? '#33213f' : hot ? '#ffe27a' : over || ring ? '#7a6590' : '#4d3a60');
      if (q.id === here) {
        ctx.strokeStyle = '#ff6f9f';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 2, w - 4, 38, 9);
        ctx.stroke();
      }
      text(ctx, q.name, x + w / 2 + (hot ? 14 : 0), y + 22, 18, out ? '#8a7899' : hot ? C.ink : '#fff', {
        max: hot ? 90 : 122,
      });
      if (hot) item(ctx, lead, x + 22, y + 21, 0.72);
      if (out) {
        ctx.strokeStyle = '#ff5a4e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + 14, y + 22);
        ctx.lineTo(x + w - 14, y + 22);
        ctx.stroke();
      }
      if (ring) {
        oval(ctx, x + w - 8, y + 4, 11, 11, C.coral);
        text(ctx, '!', x + w - 8, y + 5, 16, '#fff');
      }
      if (!mini) buttons.push({ x, y, w, h: 42, fn: () => jump(i) });
    });
  }
  function jump(i) {
    if (!day || mini || day.looking || (mode !== 'rush' && mode !== 'search')) return;
    walkTo(...ROOMS[i].mid);
  }
  function soundButton() {
    const x = 1222,
      y = 12;
    plate(x, y, 46, 46, 14, C.paper);
    poly(
      ctx,
      [
        [x + 10, y + 18],
        [x + 17, y + 18],
        [x + 25, y + 11],
        [x + 25, y + 35],
        [x + 17, y + 28],
        [x + 10, y + 28],
      ],
      C.ink,
    );
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (Sound.muted) {
      ctx.moveTo(x + 30, y + 18);
      ctx.lineTo(x + 38, y + 28);
      ctx.moveTo(x + 38, y + 18);
      ctx.lineTo(x + 30, y + 28);
    } else {
      ctx.arc(x + 26, y + 23, 6, -0.9, 0.9);
      ctx.moveTo(x + 34, y + 14);
      ctx.arc(x + 26, y + 23, 12, -0.85, 0.85);
    }
    ctx.stroke();
    buttons.push({ x, y, w: 46, h: 46, fn: () => Sound.toggle() });
  }
  // `after` draws more things that live in the flat, in the flat's own coordinates.
  function world(extra, after) {
    const hurry = !day ? 0 : mode === 'rush' ? 1 - day.left / 9 : mode === 'search' ? 1 - day.searchLeft / 12 : 0;
    ctx.save();
    ctx.scale(cam.z, cam.z);
    ctx.translate(-cam.vx + Math.sin(T * 90) * shake * 26, -cam.vy + Math.cos(T * 70) * shake * 20);
    Art.scene(ctx, {
      t: T,
      cam,
      placed: [],
      alerts: [],
      player,
      puffs,
      clock: day ? clockNow() : 495,
      bowlOn: false,
      mess: day ? day.choresDone + (day.plan.n - 1) * 2 : 3,
      tense: Math.max(0, Math.min(1, hurry)),
      ...extra,
    });
    if (after) after();
    ctx.restore();
  }
  function visible() {
    return mode === 'rush' ? day.placed : day.placed.filter((p) => p.seen && !p.taken);
  }
  function bowlItems() {
    const list = Object.keys(day.got).filter((k) => day.got[k] === 'bowl');
    list.forEach((k, i) => item(ctx, k, SPOTS.bowl.put[0] + (i - (list.length - 1) / 2) * 17, 150, 0.8));
  }
  function stickies() {
    // things you said out loud stay marked
    for (const p of remaining())
      if (p.said || p.seen) {
        const s = Logic.worn(p.spot)
            ? [player.x + 72, player.y - 205]
            : [SPOTS[p.spot].put[0], Math.max(106, SPOTS[p.spot].box[1] - 18)],
          b = Math.sin(T * 5) * 3;
        rr(ctx, s[0] - 22, s[1] - 22 + b, 46, 46, 4, 'rgba(60,20,50,.25)');
        rr(ctx, s[0] - 24, s[1] - 26 + b, 46, 46, 4, '#ffe27a');
        item(ctx, p.item, s[0] - 1, s[1] - 3 + b, 0.95);
      }
  }

  // ---------- screens ----------
  function veil(a = 0.55) {
    ctx.fillStyle = `rgba(43,26,61,${a})`;
    ctx.fillRect(0, 0, W, H);
  }
  // The title is the joke itself: panicking, with everything in plain sight and glasses on your head.
  function drawTitle() {
    // up and down the whole flat, looking for everything
    const lap = 9,
      u = (T / lap) % 2,
      out = u < 1,
      x = 260 + 2440 * (out ? u : 2 - u);
    player = {
      ...newPlayer(x, 578),
      dir: out ? 'right' : 'left',
      moving: true,
      walk: T,
      lean: out ? 0.13 : -0.13,
      mood: 'panic',
      specs: true,
    };
    camTo({ x: x + (out ? 90 : -90), y: 590 }, 1.5, false, 1 / 60);
    const things = { keys: 'fridge', wallet: 'plant', biscuits: 'washroom', buds: 'sofa', ticket: 'iron' };
    world({
      placed: Object.entries(things).map(([k, spot]) => ({ item: k, spot, slot: 0, pop: 9 })),
      clock: 509,
      mess: 12,
    });
    const g = ctx.createLinearGradient(0, 0, 0, 330);
    g.addColorStop(0, 'rgba(43,16,70,.88)');
    g.addColorStop(0.6, 'rgba(43,16,70,.5)');
    g.addColorStop(1, 'rgba(43,16,70,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 330);
    const words = [
      ['Oops,', 296, 92, 104, '#ffcf3d', -0.05],
      ['I Lost It', 648, 84, 104, '#fff', 0.015],
      ['Again', 990, 94, 112, '#ff6f9f', 0.05],
    ];
    words.forEach(([w, x, y, size, col, tilt], i) =>
      sign(w, x, y + Math.sin(T * 2.2 + i) * 4, size, col, { tilt: tilt + Math.sin(T * 1.6 + i * 2) * 0.012 }),
    );
    sign(Logic.TALE.title, 640, 182, 29, '#fff');
    button(
      958,
      586,
      262,
      84,
      'Play',
      () => {
        Sound.start();
        Sound.play('click');
        if (introDone) restart(true);
        else setMode('about');
      },
      { size: 44, fill: C.marigold, shade: '#c98500', ink: C.ink },
    );
    button(720, 598, 214, 62, 'What is this?', () => (Sound.play('click'), setMode('about')), {
      size: 25,
      fill: '#2768d8',
      shade: '#1b4a9e',
    });
    plate(52, 622, 330, 40, 12, C.ink);
    text(ctx, 'Mouse, touch or arrow keys and Space', 217, 642, 18, '#fff', { w: 600 });
  }
  // What, why and how, in about ten seconds.
  function drawAbout() {
    world({ mess: 12, clock: 509 });
    veil(0.6);
    const k = Math.min(1, modeT * 4);
    ctx.save();
    ctx.translate(0, (1 - k) ** 3 * 500);
    plate(110, 44, 1060, 632, 28, C.paper);
    sign('What is this?', 150, 96, 38, '#ffcf3d', { align: 'left' });
    text(ctx, 'A game about how our scattered attention makes us forget.', 436, 100, 29, C.ink, {
      align: 'left',
      max: 700,
    });
    sign('Why?', 150, 160, 38, '#ff6f9f', { align: 'left' });
    text(ctx, 'I lose my things all the time, because my mind is on five others.', 436, 150, 23, '#54446a', {
      align: 'left',
      w: 600,
      max: 700,
    });
    text(ctx, 'I never even notice putting them down.', 436, 180, 23, '#54446a', { align: 'left', w: 600, max: 700 });
    const steps = [
      ['1. Grab', Logic.TALE.grab, '#ffe27a'],
      ['2. Oops', 'Something rings. You put things down to deal with it.', '#ffd2cc'],
      ['3. Find', 'Can’t find it? Call Amma. Her clues rule out rooms.', '#bdf0cb'],
    ];
    steps.forEach(([a, b, fill], i) => {
      const x = 150 + i * 332,
        cx = x + 158;
      rr(ctx, x, 222, 316, 336, 22, fill);
      if (i === 0)
        ['keys', 'biscuits', 'ticket'].forEach((it, j) =>
          item(ctx, it, cx + (j - 1) * 86, 312 + Math.sin(T * 3 + j) * 6, 2, (j - 1) * 0.16),
        );
      else if (i === 1) {
        rr(ctx, cx - 112, 262, 104, 104, 26, C.ink);
        const buzz = Math.sin(T * 40) * (Math.floor(T * 1.4) % 2 ? 3 : 0);
        oval(ctx, cx - 60 + buzz, 314, 36, 36, C.coral);
        text(ctx, '!', cx - 60 + buzz, 316, 52, '#fff');
        item(ctx, 'keys', cx + 66, 300 + Math.min(1, (T * 0.8) % 2) ** 2 * 34, 2, 0.3);
        oval(ctx, cx + 66, 368, 40, 7, 'rgba(120,50,50,.25)');
      } else {
        oval(ctx, cx - 58, 314, 50, 50, '#7b4bb3');
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx - 58, 314, 50, 0, 7);
        ctx.clip();
        ctx.translate(cx - 58, 455);
        ctx.scale(1, 1);
        Art.person(ctx, { ...newPlayer(0, 0), amma: true, mood: 'happy' }, { t: T });
        ctx.restore();
        ['Hall', 'Kitchen', 'Balcony'].forEach((q, j) => {
          const yes = j === 1,
            y = 268 + j * 34;
          rr(ctx, cx + 12, y, 116, 28, 8, yes ? '#ffcf3d' : '#4d3a60');
          text(ctx, q, cx + 70, y + 15, 17, yes ? C.ink : '#a99bb8');
          if (!yes) rr(ctx, cx + 24, y + 13, 92, 3, 1, C.coral);
        });
      }
      sign(a, cx, 418, 42, '#fff');
      wrap(ctx, b, 276, 22).forEach((l, j) => text(ctx, l, cx, 466 + j * 28, 22, C.ink, { w: 600 }));
    });
    ctx.restore();
    if (k === 1)
      button(
        510,
        584,
        260,
        66,
        'Start',
        () => {
          Sound.start();
          Sound.play('click');
          introDone = true;
          restart(true);
        },
        { size: 36 },
      );
  }
  const CARDS = {
    2: ['New habit: say it out loud', 'Put something down? Hit “Say it out loud” right away. It stays marked.'],
    3: ['New habit: the key bowl', 'Leave things in the bowl by the door and they stay safe. New today: your glasses.'],
    4: [
      'New problem: you move things too',
      'Go back to a place and you may carry your things off again. Miss the cab and the week ends.',
    ],
  };
  // Something Amma really said, from the model.
  function quote(x, y, w, h, s) {
    rr(ctx, x, y, w, h, 16, '#ffe27a');
    const cy = y + h / 2;
    oval(ctx, x + 40, cy, 29, 29, '#7b4bb3');
    ctx.save();
    ctx.beginPath();
    ctx.arc(x + 40, cy, 29, 0, 7);
    ctx.clip();
    ctx.translate(x + 40, cy + 84);
    ctx.scale(0.6, 0.6);
    Art.person(ctx, { ...newPlayer(0, 0), amma: true, mood: 'happy' }, { t: T });
    ctx.restore();
    let size = 20,
      lines = wrap(ctx, s, w - 100, size);
    while (lines.length * size * 1.2 > h - 10 && size > 14) lines = wrap(ctx, s, w - 100, --size);
    lines.forEach((l, i) =>
      text(ctx, l, x + 82, cy + (i - (lines.length - 1) / 2) * size * 1.2, size, C.ink, { align: 'left', w: 600 }),
    );
  }
  function cabIcon(x, y, k) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    rr(ctx, -52, -19, 104, 40, 12, C.ink);
    rr(ctx, -34, -41, 68, 34, [15, 15, 0, 0], C.ink);
    rr(ctx, -49, -16, 98, 32, 9, C.marigold);
    rr(ctx, -31, -38, 62, 30, [12, 12, 0, 0], C.marigold);
    rr(ctx, -25, -32, 23, 17, 3, '#8fd9ff');
    rr(ctx, 2, -32, 23, 17, 3, '#8fd9ff');
    for (let i = 0; i < 8; i++) rr(ctx, -40 + i * 10, -3, 5, 5, 0, i % 2 ? '#fff' : C.ink);
    for (const w of [-28, 28]) {
      oval(ctx, w, 17, 13, 13, C.ink);
      oval(ctx, w, 17, 5, 5, '#fff');
    }
    ctx.restore();
  }
  function drawSteps(y) {
    const steps = [
      ['Grab your things', 'They pop up in yellow', '#ffe27a'],
      ['Do the chores', 'You need your hands for these', '#ffd2cc'],
      ['Find what you put down', 'No clock today. Amma can help.', '#bdf0cb'],
    ];
    steps.forEach(([a, b, fill], i) => {
      const x = 446,
        top = y + i * 78;
      rr(ctx, x, top, 388, 68, 16, fill);
      if (i === 0) item(ctx, 'keys', x + 40, top + 34, 1.3);
      else {
        oval(ctx, x + 40, top + 34, 22, 22, i === 1 ? C.coral : '#22915a');
        text(ctx, i === 1 ? '!' : '?', x + 40, top + 34, 32, '#fff');
      }
      text(ctx, a, x + 80, top + 24, 23, C.ink, { align: 'left', max: 296 });
      text(ctx, b, x + 80, top + 48, 17, '#54446a', { align: 'left', w: 600, max: 296 });
    });
  }
  // The day arrives on your phone, held up in front of the flat.
  function drawCard() {
    camTo(player, NEAR, true);
    world({ bowlOn: day.plan.can.bowl });
    veil(0.4);
    const k = Math.min(1, modeT * 3.2),
      up = (1 - k) ** 3 * 640,
      n = day.plan.n,
      story = day.plan.story,
      c = CARDS[Math.min(4, n)];
    ctx.save();
    ctx.translate(640, 372 + up);
    ctx.rotate((1 - k) * 0.12);
    ctx.translate(-640, -372);
    rr(ctx, 410, 30, 460, 760, 58, C.ink);
    rr(ctx, 416, 36, 448, 748, 52, '#5b4a6b');
    rr(ctx, 424, 44, 432, 732, 46, '#fff4e2');
    const g = ctx.createLinearGradient(0, 44, 0, 250);
    g.addColorStop(0, '#ef2d6d');
    g.addColorStop(1, '#ff8a4c');
    rr(ctx, 424, 44, 432, 176, [46, 46, 0, 0], g);
    rr(ctx, 584, 54, 112, 24, 12, C.ink);
    text(ctx, '8:00', 470, 68, 18, '#fff');
    rr(ctx, 790, 60, 30, 15, 4, '#fff');
    rr(ctx, 793, 63, 9, 9, 2, '#ef2d6d');
    text(ctx, day.name, 640, 114, 50, '#fff');
    // cab booking
    rr(ctx, 446, 152, 388, 82, 18, '#fff');
    item(ctx, n === 3 ? 'ticket' : story.key, 490, 194, 1.5);
    text(ctx, story.goal, 530, 178, 24, C.ink, { align: 'left', max: 292 });
    text(ctx, story.why, 530, 203, 18, '#54446a', { align: 'left', w: 600, max: 292 });
    text(ctx, 'Cab at 8:30', 530, 223, 15, '#b81f52', { align: 'left' });
    if (n === 1) drawSteps(248);
    else {
      const from = idea && idea.forDay === n && (idea.say || idea.waiting);
      text(ctx, c[0], 640, 268, 28, C.ink, { max: 380 });
      wrap(ctx, c[1], 372, 21).forEach((l, i) => text(ctx, l, 640, 304 + i * 27, 21, '#54446a', { w: 600 }));
      if (from) quote(446, 392, 388, 98, idea.say || 'Amma is planning your day...');
    }
    text(ctx, 'Take with you', 640, n === 1 ? 502 : 510, 18, '#54446a', { w: 600 });
    const all = day.plan.items;
    all.forEach((it, i) => item(ctx, it, 640 + (i - (all.length - 1) / 2) * 70, 548, 1.25));
    ctx.restore();
    if (k === 1)
      button(
        530,
        596,
        220,
        68,
        'Go',
        () => {
          Sound.play('click');
          setMode('rush');
        },
        { size: 36 },
      );
  }
  function drawCab() {
    world({ placed: modeT < 0.9 ? day.placed : visible().filter((p) => p.seen), bowlOn: day.plan.can.bowl }, bowlItems);
    if (modeT > 0.8 && modeT < 1) {
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.fillRect(0, 0, W, H);
    }
    ctx.save();
    ctx.translate(Math.min(0, -1280 + modeT * 5200), 0);
    ctx.fillStyle = C.marigold;
    ctx.fillRect(0, 226, W, 300);
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = i % 2 ? '#fff' : C.ink;
      ctx.fillRect(i * 50, 226, 50, 14);
      ctx.fillStyle = i % 2 ? C.ink : '#fff';
      ctx.fillRect(i * 50, 512, 50, 14);
    }
    sign('Your cab is here!', 640, 290, 76, '#fff');
    cabIcon(230, 310 + Math.sin(T * 30) * 1.5, 1.35);
    cabIcon(1050, 310 + Math.sin(T * 30) * 1.5, 1.35);
    const n = day.plan.items.length,
      lost = remaining().length,
      flipped = (i) => modeT > 1.2 + i * 0.3;
    rr(ctx, 640 - n * 52 - 16, 340, n * 104 + 32, 96, 24, C.paper);
    checklist(640 - (n - 1) * 52, 384, 2, (k, i) =>
      day.got[k] ? 'ok' : flipped(i) ? '?' : day.hold[k] != null ? 'ok' : false,
    );
    const line = !flipped(n - 1)
      ? 'You have everything, right?'
      : lost
        ? `You had ${lost === 1 ? 'one of these' : lost === n ? 'all of these' : 'these'} a minute ago. Go and find ${lost === 1 ? 'it' : 'them'}!`
        : 'You do! Run to the door!';
    text(ctx, line, 640, 474, 30, C.ink, { w: 800 });
    ctx.restore();
  }
  function drawOut() {
    world({ player: day.caught && modeT > 0.4 ? null : player, bowlOn: day.plan.can.bowl, tense: 0 });
    veil(0.35);
    const k = Math.min(1, modeT * 6),
      h = 220 * k;
    ctx.fillStyle = C.ink;
    ctx.fillRect(0, 352 - h / 2, W, h + 16);
    ctx.fillStyle = day.caught ? '#35b85c' : C.coral;
    ctx.fillRect(0, 360 - h / 2, W, h);
    cabIcon(day.caught ? 150 + modeT * 60 : 200 + modeT * modeT * 420, 356 + Math.sin(T * 30) * 1.5, 1.5);
    if (k === 1) {
      sign(day.caught ? 'Caught it!' : 'Cab gone!', 700, 332, 92, '#fff', { tilt: -0.02 });
      const m = remaining().length;
      text(
        ctx,
        day.caught
          ? `${day.plan.story.done} ${day.secondsLeft ? `${Math.ceil(day.secondsLeft)} seconds to spare.` : 'Everything in hand.'}`
          : `${day.plan.story.lost} ${m ? `${m} ${m === 1 ? 'thing is' : 'things are'} still in the flat.` : 'So close to the door, too.'}`,
        700,
        418,
        28,
        '#fff',
        { w: 600 },
      );
    }
  }
  const tapeCanvas = document.createElement('canvas');
  tapeCanvas.width = 640;
  tapeCanvas.height = 360;
  const tc = tapeCanvas.getContext('2d');
  const noiseC = document.createElement('canvas');
  noiseC.width = 160;
  noiseC.height = 90;
  {
    const n = noiseC.getContext('2d'),
      im = n.createImageData(160, 90);
    for (let i = 0; i < im.data.length; i += 4) {
      im.data[i] = im.data[i + 1] = im.data[i + 2] = Math.random() * 255;
      im.data[i + 3] = 255;
    }
    n.putImageData(im, 0, 0);
  }
  // Paint one recorded frame as security footage, seen by a camera { vx, vy, z }.
  function drawFootage(f, cam, bowlOn, stamp, still) {
    tc.save();
    tc.scale(0.5 * cam.z, 0.5 * cam.z);
    tc.translate(-cam.vx, -cam.vy);
    Art.scene(tc, {
      cam,
      t: f.clock * 1.4,
      player: { mood: 'calm', ...f },
      placed: f.placed,
      alerts: f.alerts,
      clock: f.clock,
      bowlOn,
      flat: true,
    });
    tc.restore();
    tc.globalCompositeOperation = 'saturation';
    tc.fillStyle = '#808080';
    tc.fillRect(0, 0, 640, 360);
    tc.globalCompositeOperation = 'multiply';
    tc.fillStyle = '#b9dcc4';
    tc.fillRect(0, 0, 640, 360);
    tc.globalCompositeOperation = 'source-over';
    tc.imageSmoothingEnabled = false;
    tc.globalAlpha = 0.07;
    const q = Math.floor(T * 24);
    tc.drawImage(noiseC, (q * 53) % 60, (q * 31) % 40, 100, 50, 0, 0, 640, 360);
    tc.globalAlpha = 1;
    tc.fillStyle = 'rgba(0,0,0,.16)';
    for (let y = 0; y < 360; y += 3) tc.fillRect(0, y, 640, 1);
    tc.fillStyle = 'rgba(255,255,255,.07)';
    tc.fillRect(0, ((T * 90) % 420) - 50, 640, 38);
    ctx.drawImage(tapeCanvas, 0, 0, W, H);
    const v = ctx.createRadialGradient(640, 360, 300, 640, 360, 760);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,.65)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
    if (Math.floor(T * 2) % 2 || still) oval(ctx, 62, 62, 10, 10, '#ff3b30');
    const two = (n) => String(Math.floor(n)).padStart(2, '0');
    text(ctx, `REC  ${stamp} 08:${two(f.clock % 60)}:${two((f.clock * 60) % 60)}`, 84, 63, 27, '#eafff0', {
      align: 'left',
    });
    ctx.strokeStyle = 'rgba(234,255,240,.65)';
    ctx.lineWidth = 3;
    for (const [x, y, a, b] of [
      [44, 100, 1, 1],
      [W - 44, 100, -1, 1],
      [44, 540, 1, -1],
      [W - 44, 540, -1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(x + 34 * a, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + 34 * b);
      ctx.stroke();
    }
  }
  // The old security monitor everything plays on.
  function monitor() {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.roundRect(20, 18, W - 40, H - 36, 34);
    ctx.fillStyle = '#241433';
    ctx.fill('evenodd');
    ctx.strokeStyle = '#4a3560';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(19, 17, W - 38, H - 34, 35);
    ctx.stroke();
    const g = ctx.createLinearGradient(0, 0, 520, 420);
    g.addColorStop(0, 'rgba(255,255,255,.13)');
    g.addColorStop(0.5, 'rgba(255,255,255,.03)');
    g.addColorStop(0.51, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(20, 18, W - 40, H - 36, 34);
    ctx.fill();
    ctx.restore();
  }
  // Tearing picture while the tape winds back.
  function rewind() {
    for (let i = 0; i < 9; i++) {
      const y = (Math.sin(i * 7.3 + Math.floor(T * 30)) * 0.5 + 0.5) * 640,
        h = 10 + ((i * 37) % 46);
      ctx.drawImage(tapeCanvas, 0, y / 2, 640, h / 2, Math.sin(T * 70 + i * 3) * 70, y, W, h);
      ctx.fillStyle = `rgba(234,255,240,${0.08 + (i % 3) * 0.05})`;
      ctx.fillRect(0, y, W, h * 0.4);
    }
    for (const x of [560, 640])
      poly(
        ctx,
        [
          [x, 360],
          [x + 70, 312],
          [x + 70, 408],
        ],
        '#eafff0',
      );
  }
  function aim(x, y, z) {
    const vw = W / z,
      vh = H / z;
    return { z, vx: Math.max(0, Math.min(HOME - vw, x - vw / 2)), vy: Math.max(0, Math.min(H - vh, y - vh / 2)) };
  }
  // The freeze frame: ring the thing in colour and say what happened. `u` is seconds since the freeze.
  function drawCaught(cam, spot, kind, u, line, facts, good, stat = '') {
    const px = (spot[0] - cam.vx) * cam.z,
      py = (spot[1] - cam.vy) * cam.z,
      k = Math.min(1, u * 6);
    const g = ctx.createRadialGradient(px, py, 70, px, py, 520);
    g.addColorStop(0, 'rgba(15,5,25,0)');
    g.addColorStop(1, `rgba(15,5,25,${0.62 * k})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    Art.glow(ctx, px, py, 120 * k, good ? 'rgba(150,255,180,.75)' : 'rgba(255,230,140,.8)');
    item(ctx, kind, px, py, cam.z * (1.1 + Math.max(0, 0.7 - u * 4)));
    // a hurried marker ring, drawn twice round
    ctx.strokeStyle = good ? '#5be08a' : '#ff3b4e';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 70 * k; i++) {
      const a = i * 0.17 - 1.9,
        q = 1 + i * 0.0022;
      ctx.lineTo(px + Math.cos(a) * 80 * q, py + Math.sin(a) * 66 * q + Math.sin(i * 0.5) * 1.5);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(28,12,44,.94)';
    ctx.fillRect(0, 556, W, 164);
    ctx.fillStyle = good ? '#5be08a' : C.pink;
    ctx.fillRect(0, 552, W, 6);
    text(ctx, line, 640, 594, 46, good ? '#b9f5c6' : '#fff', { max: 1160 });
    text(ctx, facts, 640, 641, 28, C.marigold, { w: 600, max: 1160 });
    if (stat) text(ctx, stat, 640, 676, 20, '#cdbfe0', { w: 600, max: 1160 });
    if (u > 0.22) {
      const pop = 1 + Math.max(0, 0.42 - u) * 5;
      sign(good ? 'Caught!' : 'Oops!', px > 760 ? 250 : 1020, 190, 116 * pop, good ? '#5be08a' : '#ff6f9f', {
        tilt: -0.1,
      });
    }
    if (u < 0.09) {
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.fillRect(0, 0, W, H);
    }
  }
  function pointer(x, y, tag) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.7, 1.7);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    poly(
      ctx,
      [
        [0, 0],
        [0, 20],
        [5, 15.5],
        [8.5, 23],
        [12, 21.5],
        [8.7, 14],
        [15, 14],
      ],
      '#fff',
    );
    ctx.stroke();
    ctx.restore();
    if (!tag) return;
    plate(x + 32, y + 16, 124, 30, 9, '#fff');
    text(ctx, 'Your cursor', x + 94, y + 31, 19, C.ink);
  }
  const BACK = 0.5; // seconds of rewinding before a clip plays
  function drawTape() {
    const s = tapeState,
      d = s.clips[s.i];
    if (!d) return;
    const back = s.t < BACK,
      ft = Math.max(0, Math.min(s.t, CLIP) - BACK),
      at = back ? d.frame + 40 - (s.t / BACK) * 72 : d.frame - 32 + ft * 17,
      idx = Math.max(0, Math.min(day.tape.length - 1, Math.round(at))),
      f = day.tape[idx],
      head = Logic.worn(d.spot),
      sp = head ? [d.x + (d.spot === 'bag' ? 32 : 0), d.y - (d.spot === 'bag' ? 62 : 166)] : SPOTS[d.spot].put,
      u = s.t - CLIP,
      punch = s.frozen ? Math.min(1, u * 7) : 0,
      tx = head ? d.x : (sp[0] + d.x) / 2,
      ty = head ? d.y - 90 : (sp[1] + d.y - 10) / 2,
      cam = aim(
        tx + (sp[0] - tx) * punch * 0.6,
        ty + (sp[1] - ty) * punch * 0.3 + punch * 30,
        1 + Math.min(1, ft / 2) * 0.8 + punch * 0.5,
      ),
      place = (q) => [(q.x - cam.vx) * cam.z, (q.y - cam.vy) * cam.z];
    ctx.save();
    if (s.frozen && u < 0.35)
      ctx.translate(Math.sin(u * 130) * 14 * (0.35 - u) * 3, Math.cos(u * 110) * 12 * (0.35 - u) * 3);
    drawFootage(f, cam, day.plan.can.bowl, day.name, s.frozen);
    if (back) rewind();
    // Not just the character: this is where the player was pointing.
    if (!back && d.focus && !d.said) {
      for (let i = Math.max(0, idx - 34); i < idx; i += 2) {
        const q = day.tape[i].focus;
        if (q) oval(ctx, ...place(q), 3.5, 3.5, `rgba(255,226,122,${0.2 + 0.7 * (1 - (idx - i) / 34)})`);
      }
      if (!s.frozen && f.focus) pointer(...place(f.focus));
    }
    if (s.frozen) {
      const name = ITEMS[d.item].name,
        many = MANY.includes(d.item),
        secs = Math.round(d.sight),
        line = d.said
          ? `${cap(name)} ${WHERE[d.spot]}. This time you noticed.`
          : day.moved[d.item]
            ? `You moved your ${name}. Now ${many ? 'they’re' : 'it’s'} ${WHERE[d.spot]}.`
            : `You put your ${name} ${WHERE[d.spot]}.`,
        doing = `You were ${CHORES[d.chore].doing}.`,
        first = day.plan.start.includes(d.item) && d.chore === 'sofa',
        quip = Logic.QUIPS[first ? 'first' : d.spot].replace('{it}', name),
        times = d.passed === 1 ? 'once' : `${d.passed} times`,
        passed = d.passed && !head ? `, and you walked past ${many ? 'them' : 'it'} ${times}` : '',
        sat = secs >= 3 && !head ? `${many ? 'They' : 'It'} sat in plain sight for ${secs} seconds${passed}.` : '';
      drawCaught(cam, sp, d.item, u, line, d.said ? doing : quip, d.said, d.said ? '' : sat);
      if (d.focus && !d.said) {
        const [x, y] = place(d.focus);
        pointer(Math.max(50, Math.min(W - 220, x)), Math.max(110, Math.min(490, y)), true);
      }
    } else if (!back) text(ctx, 'Click to skip', 1230, 676, 18, '#eafff0', { align: 'right', w: 600 });
    ctx.restore();
    monitor();
    buttons.push({ x: 0, y: 0, w: W, h: H, fn: () => (s.frozen || s.t > 0.6) && nextClip() });
  }

  // ---------- opening: the whole joke in twelve seconds ----------
  const DROP_AT = 3.1,
    CAB_AT = 5.3,
    TAPE_AT = 8.4,
    INTRO_END = 14.2;
  function introFrame(t) {
    const p = newPlayer(960, 372),
      glide = (a, b, t0, t1) => a + (b - a) * Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
    p.walk = t;
    if (t < DROP_AT) p.carry = ['keys'];
    if (t < 0.7) p.mood = 'happy';
    else if (t < 2.4) {
      p.moving = true;
      p.dir = 'left';
      p.x = glide(960, 490, 0.7, 2.4);
      p.y = glide(372, 266, 0.7, 2.0);
    } else if (t < 4) {
      Object.assign(p, { x: 490, y: 266, dir: 'up', busy: true });
    } else {
      p.x = glide(490, 660, 4, 5.2);
      p.y = glide(266, 385, 4, 5.2);
      p.moving = t < 5.2;
      p.dir = t < 5.2 ? 'right' : 'down';
      p.mood = t < CAB_AT + 0.7 ? 'happy' : 'panic';
    }
    const placed = t >= DROP_AT ? [{ item: 'keys', spot: 'fridge', slot: 0, pop: (t - DROP_AT) * 5 }] : [];
    return { ...p, placed, alerts: t > 0.6 && t < 2.5 ? [{ spot: 'fridge' }] : [], clock: 484 + t * 0.2 };
  }
  function endIntro() {
    says = [];
    Sound.music(false);
    setMode('title');
  }
  function updateIntro(dt) {
    const crossed = (t) => modeT >= t && modeT - dt < t;
    Sound.music(modeT < CAB_AT, 1);
    if (crossed(0.65)) Sound.play('alert');
    if (crossed(DROP_AT)) Sound.play('tok');
    if (crossed(2.7) || crossed(3.5)) Sound.play('hit');
    if (crossed(CAB_AT)) Sound.play('horn');
    if (crossed(6.7)) Sound.play('empty');
    if (crossed(TAPE_AT)) Sound.play('tape');
    if (crossed(TAPE_AT + 2.5)) Sound.play('freeze');
    if (modeT > INTRO_END) endIntro();
  }
  function drawIntro() {
    const t = modeT;
    if (t < TAPE_AT) {
      const f = introFrame(t),
        lost = t > CAB_AT + 0.7;
      player = f;
      ctx.save();
      const cam = aim(730, 300, 1.25);
      ctx.scale(cam.z, cam.z);
      ctx.translate(-cam.vx, -cam.vy);
      Art.scene(ctx, {
        t: T,
        cam,
        player: f,
        placed: lost ? [] : f.placed,
        alerts: f.alerts,
        clock: f.clock,
        mess: 2,
        tense: lost ? 0.7 : 0,
      });
      if (f.alerts.length) {
        bubble(442, 0 + Math.max(4, cam.vy + 4), 212, 40, '#fff', 534);
        text(ctx, 'Fridge is beeping!', 548, Math.max(4, cam.vy + 4) + 20, 21);
      }
      const say = (s, w) => {
        bubble(f.x - w / 2, f.y - 254, w, 44, C.ink, f.x);
        text(ctx, s, f.x, f.y - 232, 24, '#fff');
      };
      if (t < 0.75) say('Got my keys!', 180);
      if (t > 6.6) say('I JUST had them!', 226);
      ctx.restore();
      if (t > CAB_AT && t < 6.6) {
        const x = Math.min(0, -1280 + (t - CAB_AT) * 5200);
        ctx.fillStyle = C.ink;
        ctx.fillRect(x, 492, W, 146);
        ctx.fillStyle = C.marigold;
        ctx.fillRect(x, 500, W, 130);
        sign('Your cab is here!', x + 640, 562, 76, '#fff');
        cabIcon(x + 230, 578, 1.3);
        cabIcon(x + 1050, 578, 1.3);
      } else {
        const line =
          t < 2.4
            ? 'You have your keys.'
            : t < 4
              ? 'You need your hands for a second.'
              : t < CAB_AT
                ? 'You still have your keys. Right?'
                : 'Where are your keys?';
        ctx.font = `800 40px ${Art.FONT}`;
        const w = ctx.measureText(line).width + 60;
        rr(ctx, 640 - w / 2, 600, w, 68, 18, C.ink);
        text(ctx, line, 640, 634, 40, '#fff');
      }
    } else {
      const u = t - TAPE_AT,
        frozen = u > 2.5,
        v = u - 2.5,
        punch = frozen ? Math.min(1, v * 7) : 0,
        f = introFrame(u < 0.5 ? 4.8 - u * 6 : Math.min(3.6, 1.8 + (u - 0.5) * 0.9)),
        cam = aim(530 + punch * 10, 210 + punch * 20, 1 + Math.min(1, u / 2) * 0.8 + punch * 0.5);
      ctx.save();
      if (frozen && v < 0.35) ctx.translate(Math.sin(v * 130) * 14 * (0.35 - v) * 3, 0);
      drawFootage(f, cam, false, 'Monday', frozen);
      if (u < 0.5) rewind();
      if (frozen)
        drawCaught(
          cam,
          SPOTS.fridge.put,
          'keys',
          v,
          'You put your keys in the fridge.',
          u < 4.2 ? 'You didn’t forget. You never noticed.' : Logic.TALE.intro,
        );
      ctx.restore();
      monitor();
    }
    if (t < TAPE_AT + 2.5)
      text(ctx, 'Click to skip', 1230, 676, 18, t < TAPE_AT ? C.ink : '#eafff0', { align: 'right', w: 600 });
    buttons.push({ x: 0, y: 0, w: W, h: H, fn: () => modeT > 0.4 && endIntro() });
  }
  function star(c, x, y, size, fill) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -1.571 + i * 0.6283,
        q = i % 2 ? size * 0.48 : size;
      c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    c.closePath();
    c.lineJoin = 'round';
    c.strokeStyle = C.ink;
    c.lineWidth = 5;
    c.stroke();
    c.fillStyle = fill;
    c.fill();
  }
  // The day's evidence, pinned to a board.
  function drawResult() {
    world({ bowlOn: day.plan.can.bowl, player: null, tense: 0 });
    veil(0.62);
    plate(96, 40, 1088, 628, 20, '#8e4a28');
    rr(ctx, 114, 58, 1052, 592, 8, '#d99a5f');
    for (let i = 0; i < 260; i++)
      oval(
        ctx,
        118 + ((i * 197.3) % 1044),
        62 + ((i * 89.7) % 584),
        2.2,
        1.6,
        i % 2 ? 'rgba(120,60,30,.28)' : 'rgba(255,225,170,.35)',
      );
    const lines = day.insight.head.split(/ (?=Today,)/).flatMap((l) => wrap(ctx, l, 860, 38, 800)),
      facts = day.insight.facts.slice(0, 2),
      h = 78 + lines.length * 44 + facts.length * 28;
    ctx.save();
    ctx.translate(640, 76);
    ctx.rotate(-0.008);
    rr(ctx, -476, 6, 960, h, 4, 'rgba(60,20,30,.35)');
    rr(ctx, -480, 0, 960, h, 4, C.paper);
    rr(ctx, -458, 16, 330, 40, 9, day.caught ? '#35b85c' : C.coral);
    text(ctx, `${day.name}: ${day.caught ? 'caught the cab' : 'missed the cab'}`, -293, 36, 22, '#fff', { max: 310 });
    text(ctx, `${day.score} points`, 456, 36, 24, C.ink, { align: 'right' });
    Logic.stars(day).forEach((on, i) => {
      const u = Math.max(0, Math.min(1, (modeT - 0.25 - i * 0.22) * 5));
      star(ctx, -60 + i * 60, 38, 23 * (on ? u * (1.5 - 0.5 * u) : 1), on && u > 0 ? '#ffb81c' : '#e6dcea');
    });
    lines.forEach((l, i) => text(ctx, l, 0, 92 + i * 44, 38));
    facts.forEach((l, i) => text(ctx, l, 0, 88 + lines.length * 44 + i * 28, 21, '#54446a', { w: 600 }));
    ctx.restore();
    const its = day.plan.items,
      w = Math.min(212, 1000 / its.length),
      top = 90 + h;
    its.forEach((k, i) => {
      const d = day.drops.find((q) => q.item === k),
        got = day.got[k];
      let look = ['#ffcf5a', 'You didn’t notice'];
      if (!got) look = ['#ff8f86', 'Still lost'];
      else if (got === 'bowl' || got === 'hand') look = ['#8fdca6', 'Safe'];
      else if (d && d.said) look = ['#8fdca6', 'You noticed'];
      let where = 'left where it was';
      if (got === 'bowl') where = 'in the bowl';
      else if (d) where = WHERE[d.spot];
      else if (got === 'hand') where = 'never left your hand';
      ctx.save();
      ctx.translate(640 + (i - (its.length - 1) / 2) * w, top + 118);
      ctx.rotate([-0.035, 0.025, -0.015, 0.04, -0.03][i]);
      rr(ctx, -w / 2 + 11, -100, w - 14, 220, 4, 'rgba(60,20,30,.4)');
      rr(ctx, -w / 2 + 7, -106, w - 14, 220, 4, '#fff');
      rr(ctx, -w / 2 + 17, -96, w - 34, 104, 3, look[0]);
      item(ctx, k, 0, -44, 1.75);
      wrap(ctx, cap(where), w - 28, 19, 800).forEach((l, j) => text(ctx, l, 0, 30 + j * 21, 19));
      text(ctx, look[1], 0, 92, 18, !got ? '#b3271c' : '#54446a', { w: 600 });
      oval(ctx, 2, -101, 9, 9, 'rgba(60,20,30,.4)');
      oval(ctx, 0, -105, 9, 9, C.pink);
      oval(ctx, -3, -108, 3, 3, '#ffc2d4');
      ctx.restore();
    });
    button(
      500,
      588,
      280,
      62,
      day.plan.n === 3 && !endless
        ? 'Go home to Amma'
        : endless && !day.caught
          ? 'See your report'
          : `On to ${Logic.DAYS[day.plan.n % 7]}`,
      () => {
        Sound.play('click');
        next();
      },
      { size: 26 },
    );
  }
  // ---------- the end of the story ----------
  // Amma has lost her glasses, and you get to ask the questions she asked you.
  const HOME_ASKS = Logic.TALE.asks;
  let home = null;
  function goHome() {
    const last = history[history.length - 1],
      tale = Logic.TALE.home,
      open = !last.caught ? tale.bus : last.got.biscuits ? tale.withBiscuits : tale.without;
    home = { t: 0, asked: 0, found: 0, line: open, said: '' };
    Sound.play('win');
    setMode('home');
  }
  function askAmma(i) {
    home.asked++;
    home.said = HOME_ASKS[i][0];
    home.line = HOME_ASKS[i][1];
    home['did' + i] = true;
    home.t = 0;
    Sound.play('say');
  }
  function findGlasses() {
    if (home.found || home.asked < 1) return;
    home.found = T;
    home.line = 'On my HEAD?! Aiyo!';
    home.said = '';
    Sound.play('found');
    burst(810, 300, 70, 760, 560);
  }
  function drawHome() {
    const last = history[history.length - 1],
      start = modeT < 3.2 && !home.asked,
      z = home.found ? 1.12 : 1;
    ctx.save();
    ctx.translate(640, 400);
    ctx.scale(z, z);
    ctx.translate(-640, -400);
    Art.ammaHouse(ctx, {
      t: T,
      people: [
        {
          ...newPlayer(450, 540),
          dir: 'right',
          mood: 'happy',
          carry: last.got.biscuits && last.caught ? ['biscuits'] : [],
        },
        {
          ...newPlayer(820, 540),
          dir: home.found ? 'left' : Math.floor(T) % 3 ? 'left' : 'right',
          amma: true,
          specs: true,
          mood: home.found || start ? 'happy' : 'panic',
        },
      ],
    });
    ctx.restore();
    const say = (s, x, y, fill, ink, tip) => {
      ctx.font = `800 27px ${Art.FONT}`;
      const w = ctx.measureText(s).width + 44;
      bubble(x - w / 2, y, w, 54, fill, tip);
      text(ctx, s, x, y + 27, 27, ink);
    };
    say(
      home.asked || home.found || start ? home.line : 'Kanna, have you seen my glasses?',
      850,
      232,
      '#ffe27a',
      C.ink,
      820,
    );
    if (home.said) say(home.said, 400, 166, C.ink, '#fff', 440);
    if (home.found) {
      const u = T - home.found;
      if (u > 1) {
        plate(230, 590, 820, 56, 16, C.paper);
        text(ctx, 'So that’s where you get it from.', 640, 618, 32, C.ink);
      }
      if (u > 1.8)
        button(520, 656, 240, 52, 'See your report', () => (Sound.play('click'), setMode('report')), { size: 24 });
      return;
    }
    if (start) return;
    if (home.asked) {
      // she will never notice on her own
      ctx.strokeStyle = '#fff27a';
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.5 + Math.sin(T * 6) * 0.4;
      ctx.beginPath();
      ctx.ellipse(816, 374, 48, 30, 0, 0, 7);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    buttons.push({ x: 735, y: 325, w: 170, h: 225, fn: findGlasses });
    HOME_ASKS.forEach(([q], i) =>
      button(56 + i * 396, 640, 376, 56, q, () => askAmma(i), {
        size: 21,
        off: home['did' + i],
        fill: '#2768d8',
        shade: '#1b4a9e',
      }),
    );
    plate(430, 586, 420, 44, 14, C.ink);
    text(ctx, home.asked ? 'Seen them yet? Click them.' : 'Your turn to ask the questions.', 640, 609, 24, '#fff');
  }

  // A square card, drawn on the report and saved as a picture.
  function typeCard(c, x, y) {
    const [name, why] = Logic.losingType(history);
    c.save();
    c.translate(x, y);
    rr(c, 0, 0, 540, 540, 28, C.pink);
    c.save();
    rr(c, 14, 14, 512, 512, 18);
    c.clip();
    c.fillStyle = '#f5487f';
    c.fillRect(0, 0, 540, 540);
    c.fillStyle = C.marigold;
    c.beginPath();
    c.arc(270, 262, 150, 0, 7);
    c.fill();
    for (let i = 0; i < 18; i++) {
      c.save();
      c.translate(270, 262);
      c.rotate((i / 18) * 6.283);
      rr(c, 160, -4, 16, 8, 4, 'rgba(255,255,255,.55)');
      c.restore();
    }
    const me = newPlayer(0, 0);
    me.specs = true;
    me.mood = 'happy';
    c.save();
    c.translate(270, 385);
    c.scale(1.24, 1.24);
    Art.person(c, me, { t: 1 });
    c.restore();
    [
      ['keys', 92, 150],
      ['wallet', 448, 142],
      ['ticket', 100, 318],
      ['buds', 440, 316],
    ].forEach(([k, a, b], i) => item(c, k, a, b, 2, (i % 2 ? 1 : -1) * 0.25));
    c.fillStyle = C.paper;
    c.fillRect(0, 392, 540, 150);
    c.restore();
    text(c, 'When I lose things, I am', 270, 78, 25, '#fff', { w: 600 });
    text(c, name, 270, 426, 42, C.ink, { max: 480 });
    wrap(c, why, 470, 21).forEach((l, i) => text(c, l, 270, 462 + i * 25, 21, '#54446a', { w: 600 }));
    text(c, TITLE, 270, 45, 21, '#ffe27a');
    c.restore();
  }
  function saveCard() {
    const k = document.createElement('canvas');
    k.width = k.height = 1080;
    const c = k.getContext('2d');
    c.scale(2, 2);
    typeCard(c, 0, 0);
    const a = document.createElement('a');
    a.download = 'oops-i-lost-it-again.png';
    a.href = k.toDataURL('image/png');
    a.click();
    Sound.play('click');
  }
  function drawReport() {
    ctx.fillStyle = C.wall;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#1ea195';
    for (let i = 0; i < 12; i++) if (i % 2) ctx.fillRect(i * 107, 0, 107, H);
    typeCard(ctx, 56, 48);
    sign('You never forgot where you put them.', 640, 82, 31, '#fff', { align: 'left' });
    sign('You never noticed putting them down.', 640, 126, 31, '#ffe27a', { align: 'left' });
    const list = history.slice(-3),
      h = 66 + list.length * 58;
    rr(ctx, 636, 164, 588, h, 22, C.paper);
    text(ctx, Logic.growth(list), 930, 194, 24, C.ink, { max: 550 });
    list.forEach((d, i) => {
      const y = 218 + i * 58,
        all = Logic.chances(d);
      text(ctx, d.name, 660, y + 15, 21, C.ink, { align: 'left' });
      const habits = ['No habit yet', 'Say it out loud', 'And the key bowl'][Math.min(d.plan.n, 3) - 1];
      text(ctx, habits, 660, y + 37, 15, '#6d5d7d', { align: 'left', w: 600 });
      for (let j = 0; j < all; j++) rr(ctx, 800 + j * 62, y + 4, 56, 40, 9, j < d.noticed ? C.marigold : '#e6dcea');
      text(ctx, all ? `${d.noticed} of ${all}` : 'None', 1202, y + 24, 22, C.ink, { align: 'right' });
    });
    const y = 164 + h + 34,
      sum = history.reduce((s, d) => s + d.score, 0);
    text(
      ctx,
      `${history.flatMap(Logic.stars).filter(Boolean).length} of ${history.length * 3} stars. ${sum} points. Best ${best}.`,
      636,
      y,
      24,
      '#fff',
      { align: 'left', w: 600, max: 580 },
    );
    rr(ctx, 636, y + 22, 588, 62, 16, C.ink);
    text(ctx, 'Try this at home', 656, y + 39, 16, '#ffe27a', { align: 'left' });
    text(ctx, Logic.habit(history), 656, y + 63, 20, '#fff', { align: 'left', w: 600, max: 550 });
    if (idea && idea.say && idea.forDay === day.plan.n + 1)
      quote(636, y + 94, 588, Math.max(50, Math.min(84, 606 - y - 94)), idea.say);
    const over = endless && !day.caught,
      by = 622;
    const row = [
      [
        `Go on to ${Logic.DAYS[day.plan.n % 7]}`,
        () => {
          endless = true;
          openDay(day.plan.n + 1);
        },
        {},
      ],
      ['New week', () => restart(false), { fill: C.marigold, shade: '#c98500', ink: C.ink }],
      ['Save my card', saveCard, { fill: '#2768d8', shade: '#1b4a9e' }],
      [T < copied ? 'Copied!' : 'Copy result', share, { fill: '#2768d8', shade: '#1b4a9e' }],
    ].slice(over ? 1 : 0);
    row.forEach(([label, fn, o], i) => button(56 + i * 296, by, 280, 62, label, fn, { size: 24, ...o }));
  }
  function share() {
    const rows = history.map(
      (d) =>
        `${d.name.slice(0, 3)} ${d.plan.items.map((k) => (!d.got[k] ? '🟥' : (d.drops.find((q) => q.item === k) || { said: true }).said ? '🟩' : '🟨')).join('')} ${d.caught ? '🚕' : '❌'}`,
    );
    const s = `I am ${Logic.losingType(history)[0]}. ${TITLE}${daily ? `, ${today.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}\n${rows.join('\n')}\n${location.origin.startsWith('http') ? location.origin + location.pathname : ''}`;
    copied = T + 2;
    Sound.play('click');
    if (navigator.clipboard) navigator.clipboard.writeText(s).catch(() => {});
  }

  // ---------- loop ----------
  function update(dt) {
    T += dt;
    modeT += dt;
    moveBits(dt);
    Sound.tick(dt);
    for (const s of says) s.left -= dt;
    says = says.filter((s) => s.left > 0);
    if (toast && (toast.left -= dt) <= 0) toast = null;
    if (mode === 'rush') updateRush(dt);
    else if (mode === 'title' && modeT > 14)
      setMode('intro'); // left alone, the title plays its trailer
    else if (mode === 'intro') updateIntro(dt);
    else if (mode === 'search') updateSearch(dt);
    else if (mode === 'cab' && modeT > 2.6 + day.total * 0.3) {
      setMode('search');
      player.mood = 'calm';
      if (!remaining().length) speak('Everything on me. Go go go!');
      else if (day.plan.n === 1) speak('They were in my HAND.', 3);
      if (day.plan.n === 1 && Amma.online && remaining().length)
        note('Can’t remember? Call Amma. She knows what you were doing.', 6);
    } else if (mode === 'cab') {
      day.plan.items.forEach((k, i) => {
        const t = 1.2 + i * 0.3;
        if (!day.got[k] && modeT >= t && modeT - dt < t) Sound.play('empty');
      });
    } else if (mode === 'out' && modeT > 2.3) startTape();
    else if (mode === 'tape') updateTape(dt);
    follow(dt);
  }
  function draw() {
    buttons = [];
    if (mode === 'title') drawTitle();
    else if (mode === 'about') drawAbout();
    else if (mode === 'intro') drawIntro();
    else if (mode === 'card') drawCard();
    else if (mode === 'cab') drawCab();
    else if (mode === 'out') drawOut();
    else if (mode === 'tape') drawTape();
    else if (mode === 'result') drawResult();
    else if (mode === 'home') drawHome();
    else if (mode === 'report') drawReport();
    else {
      const search = mode === 'search';
      let ghost = null;
      if (day.ghost) {
        ghost = { ...day.tape[Math.min(day.tape.length - 1, Math.floor(day.ghost.i))], carry: [], specs: false };
      }
      world({ placed: visible(), alerts: day.alerts, bowlOn: day.plan.can.bowl, ghost }, () => {
        bowlItems();
        if (!search) return day.alerts.forEach((a) => beacon(SPOTS[a.spot], a.kind === 'get' ? '#ffcf3d' : '#ff5a4e'));
        markers();
        if (!remaining().length) beacon(SPOTS.door, '#ff6f9f');
        if (day.ghost)
          for (const d of day.drops)
            if (d.frame < day.ghost.i) {
              ctx.globalAlpha = 0.4 + 0.3 * Math.sin(T * 10);
              oval(ctx, d.x, d.y, 34, 13, '#fff27a');
              ctx.globalAlpha = 1;
            }
        stickies();
      });
      if (search) {
        const near = !path.length && nearSpot(),
          m = toHome(mouse),
          hov =
            (mouse.y < 640 &&
              Object.keys(SPOTS).find((k) => {
                const b = SPOTS[k].box;
                return m.x > b[0] && m.x < b[0] + b[2] && m.y > b[1] && m.y < b[1] + b[3];
              })) ||
            near;
        if (hov && !says.length) {
          const b = SPOTS[hov].box,
            s = hov === 'door' ? 'Leave' : SPOTS[hov].label;
          ctx.font = `800 18px ${Art.FONT}`;
          const w = ctx.measureText(s).width + 24,
            [mx, my] = toScreen(b[0] + b[2] / 2, b[1]),
            x = clampX(mx - w / 2, w),
            y = Math.max(108, my - 32);
          rr(ctx, x, y, w, 28, 9, C.ink);
          text(ctx, s, x + w / 2, y + 14, 18, '#fff');
        }
        if (!remaining().length) {
          const b = Math.sin(T * 9) * 6,
            [dx, dy] = toScreen(96, 268),
            x = Math.max(86, dx);
          poly(
            ctx,
            [
              [x - 22, dy + b],
              [x + 22, dy + b],
              [x, dy - 24 + b],
            ],
            C.pink,
          );
          rr(ctx, x - 70, dy + b, 140, 36, 10, C.pink);
          text(ctx, dx < 0 ? 'To the door!' : 'Leave!', x, dy + 18 + b, 23, '#fff');
        }
      } else drawAlerts();
      roomBar();
      if (mini) drawMini();
      drawSays();
      hud();
    }
    drawBits();
    drawPops();
    soundButton();
    if (mini && mini.options == null && buttons.length > 1)
      buttons.push(
        buttons.splice(
          buttons.findIndex((b) => b.w === W),
          1,
        )[0],
      );
    if (mode === 'tape' || mode === 'intro') buttons.push(buttons.shift());
  }
  let last = 0;
  function frame(ms) {
    const r = canvas.getBoundingClientRect(),
      k = Math.min(2, Math.max(1, (r.width * (window.devicePixelRatio || 1)) / W)),
      w = Math.round(W * k);
    if (canvas.width !== w) {
      canvas.width = w;
      canvas.height = Math.round(H * k);
    }
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    const dt = Math.min(0.05, (ms - last) / 1000 || 0);
    last = ms;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // ---------- input ----------
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  canvas.addEventListener('pointermove', (e) => {
    mouse = point = at(e);
    canvas.style.cursor = buttons.some(
      (b) => b.w < W && mouse.x > b.x && mouse.x < b.x + b.w && mouse.y > b.y && mouse.y < b.y + b.h,
    )
      ? 'pointer'
      : 'default';
  });
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.focus();
    Sound.start();
    const m = (mouse = point = at(e));
    if (e.pointerType === 'touch')
      setTimeout(() => {
        mouse = { x: -99, y: -99 };
      }, 120);
    const b = buttons.find((q) => m.x > q.x && m.x < q.x + q.w && m.y > q.y && m.y < q.y + q.h);
    if (b) return b.fn();
    const h = toHome(m);
    if ((mode !== 'rush' && mode !== 'search') || mini) return;
    const spot = Object.keys(SPOTS).find((k) => {
      const q = SPOTS[k].box;
      return h.x > q[0] - 12 && h.x < q[0] + q[2] + 12 && h.y > q[1] - 14 && h.y < q[1] + q[3] + 18;
    });
    const onSelf = Math.abs(h.x - player.x) < 42 && h.y < player.y && h.y > player.y - 205;
    // You are tall enough to stand in front of things, so a place you haven't searched yet wins the click.
    if (mode === 'search' && !day.looking && onSelf) {
      const left = remaining();
      if (!spot || day.checks[spot] || (left.length && left.every((p) => Logic.worn(p.spot)))) return patSelf();
    }
    if (day.looking) return;
    if (spot) walkTo(...SPOTS[spot].stand, spot);
    else walkTo(h.x, h.y);
  });
  const MAP = {
    ArrowLeft: 'left',
    a: 'left',
    ArrowRight: 'right',
    d: 'right',
    ArrowUp: 'up',
    w: 'up',
    ArrowDown: 'down',
    s: 'down',
  };
  addEventListener('keydown', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.ctrlKey || e.metaKey || e.altKey || Amma.onCall) return;
    if (MAP[k]) {
      keys[MAP[k]] = true;
      e.preventDefault();
      return;
    }
    if (e.repeat) {
      if (k === ' ') e.preventDefault();
      return;
    }
    if (k === 'm') Sound.toggle();
    if (k === 'q') sayIt();
    if (k === 'r') retrace();
    if (k === 'e') callAmma();
    if (mini && mini.options && '123'.includes(k)) tapMini(+k - 1);
    else if (k >= '1' && k <= '6') jump(+k - 1);
    if (k === ' ' || k === 'Enter') {
      e.preventDefault();
      Sound.start();
      if (mini) return void (mini.options || tapMini());
      if (mode === 'search') {
        if (!day.looking) {
          const s = nearSpot(60);
          s ? look(s) : patSelf();
        }
      } else if (mode === 'tape') nextClip();
      else if (mode === 'intro') endIntro();
      else if (mode === 'home' && !home.found) {
        if (modeT > 3.2) home.asked ? findGlasses() : askAmma(0);
      } else if (mode !== 'rush') {
        const b = buttons.find((q) => q.w > 60);
        if (b) b.fn();
      }
    }
  });
  addEventListener('keyup', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (MAP[k]) keys[MAP[k]] = false;
  });
  addEventListener('blur', () => {
    keys = {};
  });

  // Read-only peek used by the automated play-tests.
  window.peek = () => ({
    mode,
    modeT,
    T,
    player,
    mini: mini && { ...mini, needle: mini.type === 'needle' ? needle() : 0 },
    day,
    history,
    cam,
    home,
    buttons: buttons.map(({ x, y, w, h }) => ({ x, y, w, h })),
  });
  (document.fonts
    ? Promise.all([document.fonts.load('800 20px "Baloo 2"'), document.fonts.load('600 20px "Baloo 2"')]).catch(
        () => {},
      )
    : Promise.resolve()
  ).then(() => requestAnimationFrame(frame));
})();
