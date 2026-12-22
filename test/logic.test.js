const test = require('node:test');
const assert = require('node:assert');
const L = require('../js/logic.js');

test('every day hands you each item once, and always interrupts you after it', () => {
  for (let seed = 0; seed < 300; seed++) {
    for (let n = 1; n <= 9; n++) {
      const plan = L.dayPlan(n, L.rng(seed));
      const gets = plan.queue
        .filter((q) => q.kind === 'get')
        .map((q) => q.item)
        .sort();
      assert.deepEqual(gets.concat(plan.start).sort(), plan.items.slice().sort());
      if (plan.start.length) assert.equal(plan.queue[0].kind, 'chore', 'what you start with is interrupted first');
      const chores = plan.queue.filter((q) => q.kind === 'chore' && !q.again).map((q) => q.spot);
      assert.equal(new Set(chores).size, chores.length, 'no chore repeats');
      const again = plan.queue.filter((q) => q.again);
      assert.equal(again.length, n >= 4 ? 1 : 0, 'one revisit from Thursday on');
      assert.ok(again.every((q) => chores.includes(q.spot)));
      assert.ok(
        chores.every((c) => L.CHORES[c]),
        'chores are real',
      );
      plan.queue.forEach((q, i) => {
        if (q.kind === 'get') assert.equal(plan.queue[i + 1].kind, 'chore');
      });
      assert.ok(
        gets.every((g) => !chores.includes(L.ITEMS[g].from)),
        'chores never share a spot with a pickup',
      );
    }
  }
});

test('missed chores and muttering cost time, with a floor', () => {
  const plan = L.dayPlan(2, L.rng(1));
  assert.equal(L.searchTime(plan, 2, 1), plan.search - 2 * L.LATE_PER_MISS - 1);
  assert.equal(L.searchTime(plan, 50, 0), 25);
  assert.equal(L.searchTime(L.dayPlan(1, L.rng(1)), 3, 2), Infinity, 'no clock on the first morning');
});

test('the insight only says things that are true of the round', () => {
  const base = {
    name: 'Monday',
    total: 3,
    banked: 0,
    noticed: 0,
    collected: 1,
    checks: { bed: 3 },
    wrong: 4,
    missed: 1,
  };
  const drop = (said, alerts) => ({ spot: 'sofa', held: 4, alerts, said });
  const day = { ...base, drops: [drop(false, 1), drop(false, 1), drop(false, 0)] };
  const out = L.insight(day, null);
  assert.match(out.head, /^2 of the 3 things/);
  assert.ok(out.facts.some((f) => f.includes('4.0 seconds')));
  assert.ok(out.facts.some((f) => f.includes('same empty place 3 times')));
  const better = { ...base, name: 'Tuesday', noticed: 2, drops: [drop(true, 0), drop(true, 0), drop(false, 0)] };
  assert.match(L.insight(better, day).head, /Monday you caught yourself 0 of 3 times. Today, 2 of 3/);
});

test('the losing type is counted from the week', () => {
  const week = (over, drops) => [{ noticed: 0, banked: 0, ...over, drops }];
  const drop = (spot, extra) => ({ item: 'keys', spot, said: false, alerts: 0, passed: 0, ...extra });
  assert.equal(L.losingType(week({}, [drop('fridge')]))[0], 'The Fridge Filer');
  assert.match(L.losingType(week({}, [drop('sofa', { passed: 5 })]))[1], /5 times/);
  assert.equal(L.losingType(week({ noticed: 5 }, Array(5).fill(drop('sofa', { said: true }))))[0], 'The Narrator');
  assert.equal(L.losingType(week({}, []))[0], 'The Suspiciously Tidy One');
});

test('Amma can reorder chores but never break a day', () => {
  for (let n = 2; n <= 6; n++) {
    const plan = L.dayPlan(n, L.rng(n));
    const out = L.applyPlan(plan, { order: ['sofa', 'sofa', 'table', 'garage', 'iron'] });
    assert.equal(out.queue.length, plan.queue.length);
    assert.deepEqual(
      out.queue.map((q) => q.kind),
      plan.queue.map((q) => q.kind),
    );
    const chores = out.queue.filter((q) => q.kind === 'chore' && !q.again).map((q) => q.spot);
    assert.deepEqual(chores.slice(0, 3), ['sofa', 'table', 'iron']);
    assert.equal(new Set(chores).size, chores.length);
  }
  const plan = L.dayPlan(2, L.rng(2));
  assert.equal(L.applyPlan(plan, { failed: 1 }), plan);
});

test('the habit to try at home comes from what caught you out most', () => {
  const d = (chore, said) => ({ chore, said, taken: true });
  assert.match(L.habit([{ drops: [d('fridge'), d('sofa'), d('sofa')] }]), /phone rings/);
  assert.match(L.habit([{ drops: [d('sofa', true)] }]), /Keep saying it/);
  for (const chore of Object.keys(L.CHORES)) assert.ok(L.habit([{ drops: [d(chore)] }]), chore);
});

test('each clue rules out rooms and never the right one', () => {
  const all = ['hall', 'kitchen', 'living', 'bedroom', 'washroom', 'balcony'];
  for (let seed = 0; seed < 100; seed++) {
    const rand = L.rng(seed);
    let rooms = all;
    for (const size of [3, 2, 1, 1]) {
      rooms = L.narrow(rooms, 'living', rand);
      assert.equal(rooms.length, size);
      assert.ok(rooms.includes('living'));
    }
    let head = all;
    for (let i = 0; i < 4; i++) head = L.narrow(head, null, rand);
    assert.deepEqual(head, [], 'glasses on your head are in no room');
  }
});

test('on Tuesday the ID card is picked up with a chore still to come', () => {
  for (let seed = 0; seed < 100; seed++) {
    const { queue } = L.dayPlan(2, L.rng(seed));
    const at = queue.findIndex((q) => q.item === 'id');
    assert.ok(queue.slice(at).some((q) => q.kind === 'chore'));
    assert.ok(queue.slice(at).some((q) => q.kind === 'get' && q.item !== 'id'));
  }
});

test('the report compares days truthfully, better or worse', () => {
  const day = (name, noticed, n) => ({ name, noticed, drops: Array(n).fill({}) });
  assert.equal(
    L.growth([day('Monday', 0, 2), day('Wednesday', 3, 3)]),
    'Monday you noticed 0 of 2. Wednesday, 3 of 3!',
  );
  assert.match(L.growth([day('Monday', 0, 2), day('Wednesday', 0, 3)]), /still 0 of 3/);
  assert.match(L.growth([day('Tuesday', 2, 2), day('Wednesday', 1, 3)]), /only 1 of 3/);
  assert.equal(L.growth([day('Monday', 0, 0)]), 'How often you caught yourself');
});
