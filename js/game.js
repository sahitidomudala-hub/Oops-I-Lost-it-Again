(function () {
  'use strict';
  const TITLE = 'Oops, I Lost It Again';
  const { ITEMS, CHORES, WHERE, AMMA } = Logic;
  const { W, H, C, SPOTS, SOLID, rr, oval, poly, text, wrap, item } = Art;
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
  let focus = null; // last place the player pointed, for the CCTV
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
    return { x, y, dir: 'down', moving: false, walk: 0, carry: [], busy: false, mood: 'calm', specs: false };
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
    player = newPlayer(1060, 610);
    path = [];
    goal = null;
    mini = null;
    says = [];
    toast = null;
    setMode('card');
  }

  // ---------- walking ----------
  const CELL = 20,
    GW = W / CELL,
    GH = H / CELL;
  const blocked = (x, y) =>
    y < 256 ||
    y > 702 ||
    x < 24 ||
    x > W - 24 ||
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
      sp = 345 * dt;
    player.moving = false;
    if (mini || day.looking) return;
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
      player.walk += dt;
      if (Math.floor(player.walk * 4.2) !== b) Sound.play('step');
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
    let i = player.carry.indexOf('specs');
    const onHead = i >= 0 && (day.plan.n === 3 || day.rand() < 0.5);
    if (!onHead) i = 0;
    const it = player.carry.splice(i, 1)[0],
      at = onHead ? 'head' : spot;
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
      focus,
      frame: day.tape.length,
      pop: 0,
      x: player.x,
      y: player.y,
      clock: clockNow(),
      slot: day.placed.filter((p) => p.spot === at).length,
    };
    day.placed.push(d);
    day.drops.push(d);
    if (onHead) player.specs = true;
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
    const swap = (right, wrong) => {
      mini.options = Logic.shuffle([right, ...wrong], day.rand);
      mini.right = right;
    };
    if (g.game === 'needle') {
      mini.at = 0.35 + day.rand() * 0.4;
      mini.width = Math.max(0.17, 0.27 - day.plan.n * 0.02);
    }
    if (g.game === 'mash') mini.need = 5;
    if (g.game === 'amma') {
      const c = day.plan.idea && day.plan.idea.call,
        q = c ? [c.question, c.right, c.wrong] : AMMA[Math.floor(day.rand() * AMMA.length)];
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
      Sound.play('good');
    } else {
      mini.wait = 0.55;
      Sound.play('bad');
    }
  }
  const needle = () => {
    const p = (mini.t * 0.72) % 2;
    return p < 1 ? p : 2 - p;
  };

  function sayIt() {
    if (!day || !day.plan.can.say || mode !== 'rush' || day.sayWait > 0) return;
    const d =
      day.placed.find((p) => !p.said && p.spot === 'head') ||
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
      if (day.plan.n === 1 && day.spawned === 1) note('Click the yellow bubble to go and get it.', 4);
      if (day.plan.n === 1 && day.spawned === 2) note('Now a chore. You need your hands for this one.', 4);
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
        focus,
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
    bowl: ['Empty. Judging me.', 'Still empty.'],
    fridge: ['Curd. More curd.', 'One very old lemon.'],
    stove: ['Milk skin. Ew.', 'Only chai.'],
    washer: ['One sock. Whose?', 'Wet jeans.'],
    desk: ['47 open tabs.', 'A pen with no ink.'],
    pooja: ['Not here. Sorry, God.', 'Only incense.'],
    wardrobe: ['The chair pile won.', 'Hangers. So many hangers.'],
    plant: ['Mud.', 'A happy tulsi.'],
    table: ["Yesterday's news.", 'Crumbs.'],
    sofa: ['A biscuit from 2023.', '2 rupees!'],
    iron: ['One warm shirt.', 'Wrinkles.'],
    bed: ['Under the bed: dust.', 'So tempting.'],
    washroom: ['Four empty shampoos.', 'My tired face.'],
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
    player.mood = 'happy';
    burst(player.x, player.y - 110, 18, 420, 330);
  }
  function patSelf() {
    const p = remaining().find((q) => q.spot === 'head');
    if (p) {
      take([p]);
      player.specs = false;
      speak('They were on my HEAD?!', 2.4);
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
  const MANY = ['keys', 'buds', 'specs'];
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
        day.searchLeft -= 3;
        day.calls++;
        day.hint = a;
      },
      onClose: () => {
        canvas.focus();
        if (day.hint) note(`Amma: “${day.hint.say}”`, 9);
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
    if (left.length === 1 && left[0].spot === 'head') {
      day.headWait = (day.headWait || 0) + dt;
      if (day.headWait > 3.5 && !toast) note('You have looked everywhere except at yourself.', 5);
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
    day.secondsLeft = Math.max(0, day.searchLeft);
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
      .sort((a, b) => (a.spot === 'head') - (b.spot === 'head') || a.frame - b.frame);
    if (!clips.length) return showResult();
    tapeState = { clips, i: 0, t: 0, frozen: false };
    Sound.play('tape');
    setMode('tape');
  }
  const CLIP = 2.9,
    FREEZE = 2.3;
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
    if (day.plan.n === 3 && !endless) return setMode('report');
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
  function moveBits(dt) {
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
  function button(x, y, w, h, label, fn, o = {}) {
    const over = mouse.x > x && mouse.x < x + w && mouse.y > y && mouse.y < y + h && !o.off;
    rr(ctx, x, y + 5, w, h, 14, o.off ? '#b9aeb6' : o.shade || '#b81f52');
    rr(ctx, x, y + (over ? 2 : 0), w, h, 14, o.off ? '#d8d0d4' : o.fill || C.pink);
    text(ctx, label, x + w / 2, y + h / 2 + (over ? 2 : 0), o.size || 24, o.off ? '#756a78' : o.ink || '#fff', {
      max: w - 18,
    });
    if (!o.off) buttons.push({ x, y, w, h, fn });
  }
  function bubble(x, y, w, h, fill, tipX) {
    rr(ctx, x + 3, y + 5, w, h, 14, 'rgba(60,20,50,.25)');
    poly(
      ctx,
      [
        [tipX - 9, y + h - 2],
        [tipX + 9, y + h - 2],
        [tipX, y + h + 12],
      ],
      fill,
    );
    rr(ctx, x, y, w, h, 14, fill);
  }
  const clampX = (x, w) => Math.max(10, Math.min(W - w - 10, x));
  function headY(spot) {
    return SPOTS[spot].box[1];
  }

  function drawAlerts() {
    for (const a of day.alerts) {
      const get = a.kind === 'get',
        s = get ? ITEMS[a.item].ask : CHORES[a.spot].ask,
        box = SPOTS[a.spot].box,
        cx = box[0] + box[2] / 2;
      ctx.font = `800 20px ${Art.FONT}`;
      const w = ctx.measureText(s).width + 66,
        bounce = Math.max(0, 1 - (T - a.born) * 4) * 16 + Math.sin(T * 6 + a.born) * 2;
      const x = clampX(cx - w / 2, w),
        y = Math.max(78, headY(a.spot) - 56) - bounce;
      bubble(x, y, w, 44, get ? '#ffe27a' : '#fff', Math.max(x + 20, Math.min(x + w - 20, cx)));
      if (get) item(ctx, a.item, x + 27, y + 22, 0.92);
      else {
        const r = a.left / a.max;
        oval(ctx, x + 26, y + 22, 14, 14, '#ffd9d3');
        ctx.beginPath();
        ctx.moveTo(x + 26, y + 22);
        ctx.arc(x + 26, y + 22, 14, -Math.PI / 2, -Math.PI / 2 + r * 6.283);
        ctx.fillStyle = C.coral;
        ctx.fill();
        text(ctx, '!', x + 26, y + 22, 20, '#fff');
      }
      text(ctx, s, x + 50, y + 22, 20, C.ink, { align: 'left' });
    }
  }
  function drawSays() {
    for (const s of says) {
      ctx.font = `800 22px ${Art.FONT}`;
      const w = ctx.measureText(s.s).width + 34,
        x = clampX(player.x - w / 2, w),
        y = Math.max(72, player.y - 214);
      bubble(x, y, w, 42, C.ink, Math.max(x + 18, Math.min(x + w - 18, player.x)));
      text(ctx, s.s, x + w / 2, y + 21, 22, '#fff');
    }
  }
  function drawMini() {
    const w = 400,
      h = mini.options ? 150 : 128,
      left = player.x < W / 2;
    let x = left ? player.x + 95 : player.x - 95 - w,
      y = Math.max(280, Math.min(H - h - 24, player.y - 40));
    x = clampX(x, w);
    if (mini.wait > 0) x += Math.sin(T * 60) * 6;
    rr(ctx, x + 4, y + 7, w, h, 18, 'rgba(60,20,50,.3)');
    rr(ctx, x, y, w, h, 18, mini.done ? '#c9f3d2' : C.paper);
    text(
      ctx,
      mini.done ? 'Done!' : mini.type === 'amma' ? `Amma: “${mini.prompt}”` : mini.prompt,
      x + w / 2,
      y + 32,
      25,
      C.ink,
      { max: w - 30 },
    );
    if (mini.type === 'needle') {
      rr(ctx, x + 28, y + 60, w - 56, 26, 13, '#e6dcea');
      rr(ctx, x + 28 + (mini.at - mini.width / 2) * (w - 56), y + 60, mini.width * (w - 56), 26, 8, '#35b85c');
      const n = x + 28 + needle() * (w - 56);
      rr(ctx, n - 5, y + 52, 10, 42, 5, C.ink);
      text(ctx, 'Click or press Space', x + w / 2, y + 109, 16, '#6d5d7d', { w: 600 });
    } else if (mini.type === 'mash') {
      for (let i = 0; i < mini.need; i++)
        rr(ctx, x + 30 + i * 69, y + 58, 62, 28, 9, i < mini.hits ? C.marigold : '#e6dcea');
      text(ctx, 'Click or press Space, fast', x + w / 2, y + 108, 16, '#6d5d7d', { w: 600 });
    } else
      mini.options.forEach((o, i) => {
        const bx = x + 14 + i * 126;
        button(bx, y + 64, 120, 54, o, () => tapMini(i), {
          size: 19,
          fill: mini.done && mini.options[i] === mini.right ? '#35b85c' : '#2768d8',
          shade: '#1b4a9e',
        });
        text(ctx, String(i + 1), bx + 60, y + 135, 14, '#6d5d7d', { w: 600 });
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
      p = search ? left / day.searchMax : left / day.plan.rush;
    rr(ctx, 14, 12, 330, 48, 15, C.ink);
    if (search) {
      text(ctx, 'Cab leaves in', 30, 37, 20, '#fff', { align: 'left' });
      text(ctx, String(Math.max(0, Math.ceil(left))), 178, 37, 32, left < 8 ? '#ff8f7f' : C.marigold);
    } else {
      const m = clockNow(),
        mm = String(Math.floor(m % 60)).padStart(2, '0');
      text(ctx, `${day.name} 8:${mm === '30' ? '30' : mm}`, 30, 37, 22, '#fff', { align: 'left', max: 170 });
    }
    rr(ctx, 210, 29, 118, 14, 7, '#5b4a6b');
    rr(ctx, 210, 29, Math.max(8, 118 * p), 14, 7, p < 0.3 ? C.coral : C.marigold);
    const wide = day.plan.items.length * 52 + 16;
    rr(ctx, 356, 12, wide, 48, 15, C.paper);
    checklist(390, 35, 1, (k) => (search ? day.got[k] && 'ok' : day.hold[k] != null && 'ok'));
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
      rr(ctx, W / 2 - w / 2, 672, w, 38, 12, C.ink);
      text(ctx, toast.s, W / 2, 691, 20, '#fff', { w: 600 });
    }
  }
  function soundButton() {
    const x = 1222,
      y = 12;
    rr(ctx, x, y, 46, 46, 14, C.paper);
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
  function world(extra) {
    const st = { t: T, placed: [], alerts: [], player, clock: day ? clockNow() : 495, bowlOn: false, ...extra };
    Art.scene(ctx, st);
  }
  function visible() {
    return mode === 'rush' ? day.placed : day.placed.filter((p) => p.seen && !p.taken);
  }
  function bowlItems() {
    const list = Object.keys(day.got).filter((k) => day.got[k] === 'bowl');
    list.forEach((k, i) => item(ctx, k, 222 + (i - (list.length - 1) / 2) * 17, 150, 0.8));
  }
  function stickies() {
    // things you said out loud stay marked
    for (const p of remaining())
      if (p.said || p.seen) {
        const s =
            p.spot === 'head'
              ? [player.x + 46, player.y - 130]
              : [SPOTS[p.spot].put[0], Math.max(96, SPOTS[p.spot].box[1] - 18)],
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
  function drawTitle() {
    const spots = ['sofa', 'fridge', 'plant', 'iron'];
    world({
      player: { ...newPlayer(640, 640), mood: Math.floor(T / 2) % 2 ? 'panic' : 'calm', specs: true },
      placed: ['buds', 'wallet', 'keys', 'id'].map((k, i) => ({ item: k, spot: spots[i], slot: 0, pop: 9 })),
      bowlOn: true,
    });
    rr(ctx, 196, 214, 888, 218, 30, 'rgba(60,20,50,.3)');
    rr(ctx, 190, 204, 888, 218, 30, C.pink);
    rr(ctx, 202, 216, 864, 194, 22, '#f5487f');
    text(ctx, TITLE, 634, 288, 88, '#fff', { max: 820 });
    text(ctx, 'A hidden object game where you’re the one who hid everything.', 634, 366, 27, '#fff', {
      w: 600,
      max: 820,
    });
    button(
      520,
      450,
      240,
      72,
      'Play',
      () => {
        Sound.start();
        Sound.play('click');
        if (introDone) restart(true);
        else setMode('intro');
      },
      { size: 36, fill: C.marigold, shade: '#c98500', ink: C.ink },
    );
    rr(ctx, 340, 664, 600, 40, 12, C.ink);
    text(ctx, 'Click where to go, or use arrow keys and Space. New flat every day.', 640, 684, 20, '#fff', { w: 600 });
  }
  const CARDS = {
    1: ['Catch the cab with everything', ''],
    2: ['New habit: say it out loud', 'Put something down? Press Q to say where. It stays marked.'],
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
    oval(ctx, x + 40, cy - 21, 9, 8, '#4a4152');
    oval(ctx, x + 40, cy - 5, 18, 18, '#4a4152');
    oval(ctx, x + 40, cy, 14, 16, '#b9744a');
    oval(ctx, x + 40, cy - 8, 2.2, 2.2, '#d2201f');
    oval(ctx, x + 35, cy, 2, 2.4, C.ink);
    oval(ctx, x + 45, cy, 2, 2.4, C.ink);
    let size = 20,
      lines = wrap(ctx, s, w - 100, size);
    while (lines.length * size * 1.2 > h - 10 && size > 14) lines = wrap(ctx, s, w - 100, --size);
    lines.forEach((l, i) =>
      text(ctx, l, x + 82, cy + (i - (lines.length - 1) / 2) * size * 1.2, size, C.ink, { align: 'left', w: 600 }),
    );
  }
  function drawSteps() {
    const steps = [
      ['Grab your things', 'Yellow bubbles', '#ffe27a'],
      ['Do the chores', 'White bubbles', '#ffd9d3'],
      ['Find it all, then run', 'Before the cab leaves', '#c9f3d2'],
    ];
    steps.forEach(([a, b, fill], i) => {
      const x = 356 + i * 190;
      rr(ctx, x, 300, 182, 168, 16, fill);
      if (i === 0) {
        item(ctx, 'keys', x + 52, 346, 1.5);
        item(ctx, 'wallet', x + 128, 346, 1.4);
      } else if (i === 1) {
        oval(ctx, x + 91, 344, 27, 27, C.coral);
        text(ctx, '!', x + 91, 344, 40, '#fff');
      } else {
        rr(ctx, x + 42, 336, 98, 32, 9, C.marigold);
        rr(ctx, x + 60, 316, 58, 28, [12, 12, 0, 0], C.marigold);
        rr(ctx, x + 66, 322, 21, 16, 3, '#8fd9ff');
        rr(ctx, x + 91, 322, 21, 16, 3, '#8fd9ff');
        for (const w of [62, 120]) {
          oval(ctx, x + w, 368, 11, 11, C.ink);
          oval(ctx, x + w, 368, 4, 4, '#fff');
        }
      }
      text(ctx, a, x + 91, 408, 20, C.ink, { max: 168 });
      text(ctx, b, x + 91, 436, 17, '#54446a', { w: 600, max: 168 });
    });
  }
  function drawCard() {
    world({ bowlOn: day.plan.can.bowl });
    veil(0.45);
    const k = Math.min(1, modeT * 5),
      n = day.plan.n,
      c = CARDS[Math.min(4, n)];
    ctx.save();
    ctx.translate(640, 350);
    ctx.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k);
    ctx.translate(-640, -350);
    rr(ctx, 336, 146, 616, 424, 22, 'rgba(30,10,40,.35)');
    rr(ctx, 330, 138, 616, 424, 22, C.paper);
    rr(ctx, 330, 138, 616, 92, [22, 22, 0, 0], C.pink);
    for (const x of [450, 826]) {
      rr(ctx, x - 8, 118, 16, 44, 8, C.ink);
    }
    text(ctx, day.name, 638, 188, 52, '#fff');
    text(ctx, c[0], 638, 274, 32, C.ink, { max: 560 });
    if (n === 1) drawSteps();
    else {
      wrap(ctx, c[1], 520, 24).forEach((l, i) => text(ctx, l, 638, 324 + i * 32, 24, '#54446a', { w: 600 }));
      if (idea && idea.forDay === n && (idea.say || idea.waiting))
        quote(364, 396, 548, 78, idea.say || 'Amma is planning your day...');
      else {
        const n2 = day.plan.items.length;
        day.plan.items.forEach((it, i) => item(ctx, it, 638 + (i - (n2 - 1) / 2) * 66, 444, 1.5));
      }
    }
    ctx.restore();
    button(
      538,
      484,
      200,
      58,
      'Go',
      () => {
        Sound.play('click');
        setMode('rush');
      },
      { size: 28 },
    );
  }
  function drawCab() {
    world({ placed: modeT < 0.9 ? day.placed : visible().filter((p) => p.seen), bowlOn: day.plan.can.bowl });
    bowlItems();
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
    text(ctx, 'Your cab is here!', 640, 294, 74);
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
    world({ player: day.caught && modeT > 0.4 ? null : player, bowlOn: day.plan.can.bowl });
    veil(0.35);
    const k = Math.min(1, modeT * 6),
      h = 190 * k;
    ctx.fillStyle = day.caught ? '#35b85c' : C.coral;
    ctx.fillRect(0, 360 - h / 2, W, h);
    if (k === 1) {
      text(ctx, day.caught ? 'Caught it!' : 'Cab cancelled', 640, 336, 72, '#fff');
      const m = remaining().length;
      text(
        ctx,
        day.caught
          ? `${Math.ceil(day.secondsLeft)} seconds to spare, everything in hand.`
          : m
            ? `₹60 fee, and ${m} ${m === 1 ? 'thing is' : 'things are'} still somewhere in this flat.`
            : 'You had everything. You just had to get to the door.',
        640,
        400,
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
      t: f.clock * 1.4,
      player: { mood: 'calm', ...f },
      placed: f.placed,
      alerts: f.alerts,
      clock: f.clock,
      bowlOn,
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
    if (Math.floor(T * 2) % 2 || still) oval(ctx, 44, 42, 9, 9, '#ff3b30');
    const two = (n) => String(Math.floor(n)).padStart(2, '0');
    text(ctx, `CCTV, ${stamp} 08:${two(f.clock % 60)}:${two((f.clock * 60) % 60)}`, 64, 43, 26, '#eafff0', {
      align: 'left',
    });
  }
  function aim(x, y, z) {
    const vw = W / z,
      vh = H / z;
    return { z, vx: Math.max(0, Math.min(W - vw, x - vw / 2)), vy: Math.max(0, Math.min(H - vh, y - vh / 2)) };
  }
  // The freeze frame: ring the thing in colour and say what happened.
  function drawCaught(cam, spot, kind, k, line, facts, good) {
    const px = (spot[0] - cam.vx) * cam.z,
      py = (spot[1] - cam.vy) * cam.z;
    oval(ctx, px, py, 56 * k, 48 * k, 'rgba(255,250,240,.88)');
    item(ctx, kind, px, py, cam.z * 1.15);
    ctx.strokeStyle = '#ff3b30';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(px, py, 62 + (1 - k) * 160, 54 + (1 - k) * 140, -0.15, 0, 6.283 * k);
    ctx.stroke();
    ctx.fillStyle = 'rgba(20,10,30,.9)';
    ctx.fillRect(0, 560, W, 160);
    text(ctx, line, 640, 610, 48, good ? '#b9f5c6' : '#fff', { max: 1200 });
    text(ctx, facts, 640, 668, 28, C.marigold, { w: 600, max: 1200 });
  }
  function drawTape() {
    const s = tapeState,
      d = s.clips[s.i];
    if (!d) return;
    const ft = Math.min(s.t, CLIP),
      f = day.tape[Math.max(0, Math.min(day.tape.length - 1, Math.round(d.frame - 32 + ft * 20 * 0.86)))],
      head = d.spot === 'head',
      sp = head ? [d.x, d.y - 128] : SPOTS[d.spot].put,
      cam = aim(
        head ? d.x : (sp[0] + d.x) / 2,
        head ? d.y - 60 : (sp[1] + d.y - 10) / 2,
        1 + Math.min(1, ft / 2) * 0.9,
      );
    drawFootage(f, cam, day.plan.can.bowl, day.name, s.frozen);
    if (s.frozen) {
      const name = ITEMS[d.item].name,
        many = ['keys', 'buds', 'specs'].includes(d.item),
        secs = Math.round(d.sight),
        line = d.said
          ? `${cap(name)} ${WHERE[d.spot]}. This time you noticed.`
          : day.moved[d.item]
            ? `Oops. You moved your ${name}. Now ${many ? 'they’re' : 'it’s'} ${WHERE[d.spot]}.`
            : `Oops. You put your ${name} ${WHERE[d.spot]}.`,
        doing = `You were ${CHORES[d.chore].doing}.`,
        sat =
          secs >= 3
            ? ` ${many ? 'They' : 'It'} sat in plain sight for ${secs} seconds${d.passed && !head ? `, and you walked past ${many ? 'them' : 'it'} ${d.passed === 1 ? 'once' : `${d.passed} times`}` : ''}.`
            : '';
      drawCaught(cam, sp, d.item, Math.min(1, (s.t - CLIP) * 6), line, d.said ? doing : doing + sat, d.said);
      if (d.focus && !d.said) {
        // Not just the character: this is where the player was pointing.
        const mx = Math.max(30, Math.min(W - 190, (d.focus.x - cam.vx) * cam.z)),
          my = Math.max(80, Math.min(510, (d.focus.y - cam.vy) * cam.z));
        ctx.save();
        ctx.translate(mx, my);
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
        rr(ctx, mx + 30, my + 14, 126, 32, 9, '#fff');
        text(ctx, 'Your cursor', mx + 93, my + 30, 19, C.ink);
      }
    } else text(ctx, 'Click to skip', 1250, 690, 18, '#eafff0', { align: 'right', w: 600 });
    buttons.push({ x: 0, y: 0, w: W, h: H, fn: () => (s.frozen || s.t > 0.4) && nextClip() });
  }

  // ---------- opening: the whole joke in twelve seconds ----------
  const DROP_AT = 3.1,
    CAB_AT = 5.3,
    TAPE_AT = 8.4,
    INTRO_END = 14.2;
  function introFrame(t) {
    const p = newPlayer(760, 420),
      glide = (a, b, t0, t1) => a + (b - a) * Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
    p.walk = t;
    if (t < DROP_AT) p.carry = ['keys'];
    if (t < 0.7) p.mood = 'happy';
    else if (t < 2.4) {
      p.moving = true;
      p.dir = 'left';
      p.x = glide(760, 300, 0.7, 2.4);
      p.y = glide(420, 266, 0.7, 2.0);
    } else if (t < 4) {
      Object.assign(p, { x: 300, y: 266, dir: 'up', busy: true });
    } else {
      p.x = glide(300, 620, 4, 5.2);
      p.y = glide(266, 400, 4, 5.2);
      p.moving = t < 5.2;
      p.dir = t < 5.2 ? 'right' : 'down';
      p.mood = t < CAB_AT + 0.7 ? 'happy' : 'panic';
    }
    const placed = t >= DROP_AT ? [{ item: 'keys', spot: 'fridge', slot: 0, pop: (t - DROP_AT) * 5 }] : [];
    return { ...p, placed, alerts: t > 0.6 && t < 2.5 ? [{ spot: 'fridge' }] : [], clock: 484 + t * 0.2 };
  }
  function endIntro() {
    introDone = true;
    says = [];
    Sound.music(false);
    restart(true);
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
      const cam = aim(560, 300, 1.25);
      ctx.scale(cam.z, cam.z);
      ctx.translate(-cam.vx, -cam.vy);
      Art.scene(ctx, { t: T, player: f, placed: lost ? [] : f.placed, alerts: f.alerts, clock: f.clock });
      if (f.alerts.length) {
        bubble(252, 0 + Math.max(4, cam.vy + 4), 212, 40, '#fff', 344);
        text(ctx, 'Fridge is beeping!', 358, Math.max(4, cam.vy + 4) + 20, 21);
      }
      const say = (s, w) => {
        bubble(f.x - w / 2, f.y - 210, w, 44, C.ink, f.x);
        text(ctx, s, f.x, f.y - 188, 24, '#fff');
      };
      if (t < 0.75) say('Got my keys!', 180);
      if (t > 6.6) say('I JUST had them!', 226);
      ctx.restore();
      if (t > CAB_AT && t < 6.6) {
        const x = Math.min(0, -1280 + (t - CAB_AT) * 5200);
        ctx.fillStyle = C.marigold;
        ctx.fillRect(x, 500, W, 130);
        text(ctx, 'Your cab is here!', x + 640, 566, 70);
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
        f = introFrame(Math.min(3.6, 1.7 + u * 0.76)),
        cam = aim(340, 210, 1 + Math.min(1, u / 2) * 0.9);
      drawFootage(f, cam, false, 'Monday', frozen);
      if (frozen)
        drawCaught(
          cam,
          SPOTS.fridge.put,
          'keys',
          Math.min(1, (u - 2.5) * 6),
          'Oops. You put your keys in the fridge.',
          u < 4 ? 'You didn’t forget. You never noticed.' : 'Now it’s your turn. Don’t lose everything.',
        );
    }
    if (t < TAPE_AT + 2.5)
      text(ctx, 'Click to skip', 1250, 700, 18, t < TAPE_AT ? C.ink : '#eafff0', { align: 'right', w: 600 });
    buttons.push({ x: 0, y: 0, w: W, h: H, fn: () => modeT > 0.4 && endIntro() });
  }
  function drawResult() {
    world({ bowlOn: day.plan.can.bowl, player: null });
    veil(0.5);
    rr(ctx, 146, 58, 1000, 612, 26, 'rgba(30,10,40,.35)');
    rr(ctx, 140, 50, 1000, 612, 26, C.paper);
    rr(ctx, 140, 50, 1000, 70, [26, 26, 0, 0], day.caught ? '#35b85c' : C.coral);
    text(ctx, `${day.name}: ${day.caught ? 'caught the cab' : 'missed the cab'}`, 172, 86, 32, '#fff', {
      align: 'left',
    });
    text(ctx, `${day.score} points`, 1108, 86, 28, '#fff', { align: 'right' });
    const lines = day.insight.head.split(/ (?=Today,)/).flatMap((l) => wrap(ctx, l, 900, 38, 800));
    lines.forEach((l, i) => text(ctx, l, 640, 170 + i * 44, 38));
    const y0 = 170 + lines.length * 44;
    day.insight.facts.slice(0, 2).forEach((l, i) => text(ctx, l, 640, y0 + 2 + i * 30, 22, '#54446a', { w: 600 }));
    const its = day.plan.items,
      w = Math.min(230, 920 / its.length),
      y = 350;
    its.forEach((k, i) => {
      const x = 640 + (i - (its.length - 1) / 2) * w,
        d = day.drops.find((q) => q.item === k),
        got = day.got[k],
        bg = !got ? '#ffd9d3' : d && !d.said ? '#ffedb0' : '#d2f3d9';
      rr(ctx, x - w / 2 + 7, y, w - 14, 176, 16, bg);
      item(ctx, k, x, y + 44, 1.7);
      wrap(
        ctx,
        cap(
          got === 'bowl'
            ? 'in the bowl'
            : d
              ? WHERE[d.spot]
              : got === 'hand'
                ? 'never left your hand'
                : 'left where it was',
        ),
        w - 34,
        20,
        800,
      ).forEach((l, j) => text(ctx, l, x, y + 94 + j * 23, 20));
      text(
        ctx,
        !got
          ? 'Still lost'
          : got === 'bowl'
            ? 'Safe'
            : got === 'hand'
              ? 'Safe'
              : d && d.said
                ? 'Noticed, found'
                : 'Found',
        x,
        y + 152,
        19,
        !got ? '#b3271c' : '#54446a',
        { w: 600 },
      );
    });
    button(
      500,
      574,
      280,
      62,
      day.plan.n === 3 && !endless
        ? 'See your report'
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
    c.scale(1.55, 1.55);
    Art.person(c, me, { t: 1 });
    c.restore();
    [
      ['keys', 92, 150],
      ['wallet', 448, 142],
      ['id', 100, 318],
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
    text(ctx, 'You never forgot where you put them.', 636, 86, 32, '#fff', { align: 'left', max: 560 });
    text(ctx, 'You never noticed putting them down.', 636, 126, 32, '#ffe27a', { align: 'left', max: 560 });
    const list = history.slice(-3),
      h = 66 + list.length * 58;
    rr(ctx, 636, 164, 588, h, 22, C.paper);
    text(ctx, 'How often you caught yourself', 930, 194, 22, '#54446a', { w: 600 });
    list.forEach((d, i) => {
      const y = 218 + i * 58,
        all = Logic.chances(d);
      text(ctx, d.name, 660, y + 24, 23, C.ink, { align: 'left' });
      for (let j = 0; j < all; j++) rr(ctx, 800 + j * 62, y + 4, 56, 40, 9, j < d.noticed ? C.marigold : '#e6dcea');
      text(ctx, all ? `${d.noticed} of ${all}` : 'None', 1202, y + 24, 22, C.ink, { align: 'right' });
    });
    const y = 164 + h + 34,
      sum = history.reduce((s, d) => s + d.score, 0);
    text(
      ctx,
      `${sum} points. Best ${best}. Cabs caught: ${history.filter((d) => d.caught).length} of ${history.length}.`,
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
    else if (mode === 'intro') updateIntro(dt);
    else if (mode === 'search') updateSearch(dt);
    else if (mode === 'cab' && modeT > 2.6 + day.total * 0.3) {
      setMode('search');
      player.mood = 'calm';
      if (!remaining().length) speak('Everything on me. Go go go!');
      else if (day.plan.n === 1 && Amma.online) note('Can’t remember? Call Amma. She knows what you were doing.', 6);
    } else if (mode === 'cab') {
      day.plan.items.forEach((k, i) => {
        const t = 1.2 + i * 0.3;
        if (!day.got[k] && modeT >= t && modeT - dt < t) Sound.play('empty');
      });
    } else if (mode === 'out' && modeT > 2.3) startTape();
    else if (mode === 'tape') updateTape(dt);
  }
  function draw() {
    buttons = [];
    if (mode === 'title') drawTitle();
    else if (mode === 'intro') drawIntro();
    else if (mode === 'card') drawCard();
    else if (mode === 'cab') drawCab();
    else if (mode === 'out') drawOut();
    else if (mode === 'tape') drawTape();
    else if (mode === 'result') drawResult();
    else if (mode === 'report') drawReport();
    else {
      const search = mode === 'search';
      let ghost = null;
      if (day.ghost) {
        ghost = { ...day.tape[Math.min(day.tape.length - 1, Math.floor(day.ghost.i))], carry: [], specs: false };
      }
      world({ placed: visible(), alerts: day.alerts, bowlOn: day.plan.can.bowl, ghost });
      bowlItems();
      if (search) {
        if (day.ghost)
          for (const d of day.drops)
            if (d.frame < day.ghost.i) {
              ctx.globalAlpha = 0.4 + 0.3 * Math.sin(T * 10);
              oval(ctx, d.x, d.y, 34, 13, '#fff27a');
              ctx.globalAlpha = 1;
            }
        stickies();
        const near = !path.length && nearSpot(),
          hov =
            Object.keys(SPOTS).find((k) => {
              const b = SPOTS[k].box;
              return mouse.x > b[0] && mouse.x < b[0] + b[2] && mouse.y > b[1] && mouse.y < b[1] + b[3];
            }) || near;
        if (hov && !says.length) {
          const b = SPOTS[hov].box,
            s = hov === 'door' ? 'Leave' : SPOTS[hov].label;
          ctx.font = `800 18px ${Art.FONT}`;
          const w = ctx.measureText(s).width + 24,
            x = clampX(b[0] + b[2] / 2 - w / 2, w),
            y = Math.max(66, b[1] - 32);
          rr(ctx, x, y, w, 28, 9, C.ink);
          text(ctx, s, x + w / 2, y + 14, 18, '#fff');
        }
        if (!remaining().length) {
          const b = Math.sin(T * 9) * 6;
          poly(
            ctx,
            [
              [74, 268 + b],
              [118, 268 + b],
              [96, 244 + b],
            ],
            C.pink,
          );
          rr(ctx, 40, 268 + b, 112, 34, 10, C.pink);
          text(ctx, 'Run!', 96, 285 + b, 24, '#fff');
        }
      } else drawAlerts();
      if (mini) drawMini();
      drawSays();
      hud();
    }
    drawBits();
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
    mouse = focus = at(e);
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
    const m = (mouse = focus = at(e));
    if (e.pointerType === 'touch')
      setTimeout(() => {
        mouse = { x: -99, y: -99 };
      }, 120);
    const b = buttons.find((q) => m.x > q.x && m.x < q.x + q.w && m.y > q.y && m.y < q.y + q.h);
    if (b) return b.fn();
    if ((mode !== 'rush' && mode !== 'search') || mini) return;
    if (
      mode === 'search' &&
      !day.looking &&
      Math.abs(m.x - player.x) < 30 &&
      m.y < player.y &&
      m.y > player.y - 165 &&
      !Object.values(SPOTS).some(
        (s) =>
          m.x > s.box[0] &&
          m.x < s.box[0] + s.box[2] &&
          m.y > s.box[1] &&
          m.y < s.box[1] + s.box[3] &&
          m.y < player.y - 118,
      )
    )
      return patSelf();
    let spot = Object.keys(SPOTS).find((k) => {
      const q = SPOTS[k].box;
      return m.x > q[0] - 4 && m.x < q[0] + q[2] + 4 && m.y > q[1] - 4 && m.y < q[1] + q[3] + 8;
    });
    if (!spot && mode === 'rush') {
      const a = day.alerts.find(
        (q) =>
          Math.abs(m.x - (SPOTS[q.spot].box[0] + SPOTS[q.spot].box[2] / 2)) < 130 &&
          Math.abs(m.y - (Math.max(78, headY(q.spot) - 56) + 22)) < 30,
      );
      if (a) spot = a.spot;
    }
    if (day.looking) return;
    if (spot) walkTo(...SPOTS[spot].stand, spot);
    else walkTo(m.x, m.y);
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
      else if (mode !== 'rush') {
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
    buttons: buttons.map(({ x, y, w, h }) => ({ x, y, w, h })),
  });
  (document.fonts
    ? Promise.all([document.fonts.load('800 20px "Baloo 2"'), document.fonts.load('600 20px "Baloo 2"')]).catch(
        () => {},
      )
    : Promise.resolve()
  ).then(() => requestAnimationFrame(frame));
})();
