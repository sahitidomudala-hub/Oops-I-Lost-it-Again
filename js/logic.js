// Pure game rules: no canvas, no audio. Runs in the browser and in Node tests.
(function (root) {
  const ITEMS = {
    keys: { name: 'keys', from: 'door', ask: 'Keys are in the lock' },
    wallet: { name: 'wallet', from: 'wardrobe', ask: "Wallet, yesterday's jeans" },
    biscuits: { name: 'biscuits', from: 'shelf', ask: 'Biscuits for Amma!' },
    ticket: { name: 'ticket', from: 'washer', ask: 'Ticket is in the wash!' },
    id: { name: 'ID card', from: 'shelf', ask: 'ID card is on the shelf' },
    buds: { name: 'earphones', from: 'desk', ask: 'Earphones are charged' },
    specs: { name: 'glasses', from: 'bed', ask: 'Glasses are on the bed' },
  };

  // Every chore needs your hands, so whatever you were holding goes down there.
  const CHORES = {
    stove: {
      ask: 'Milk is boiling over!',
      game: 'needle',
      prompt: 'Turn it off in the green',
      doing: 'saving the milk',
    },
    sofa: { ask: 'Amma is calling', game: 'amma', prompt: '', doing: 'on the phone with Amma' },
    fridge: {
      ask: 'Fridge door is beeping',
      game: 'mash',
      prompt: 'Shove it shut!',
      doing: 'fighting the fridge door',
    },
    plant: {
      ask: 'Tulsi needs water',
      game: 'needle',
      prompt: 'Stop pouring in the green',
      doing: 'watering the tulsi',
    },
    iron: { ask: 'Iron is still on!', game: 'mash', prompt: 'Yank the plug!', doing: 'unplugging the iron' },
    pooja: {
      ask: 'Diya went out',
      game: 'needle',
      prompt: 'Strike the match in the green',
      doing: 'lighting the diya',
    },
    washroom: {
      ask: 'Tap is still running!',
      game: 'mash',
      prompt: 'Tighten that tap!',
      doing: 'closing the washroom tap',
    },
    table: { ask: 'Laptop wants an OTP', game: 'otp', prompt: '', doing: 'typing an OTP' },
  };

  const WHERE = {
    stove: 'next to the milk pan',
    sofa: 'between the sofa cushions',
    fridge: 'in the fridge',
    plant: 'in the tulsi pot',
    iron: 'on the ironing board',
    pooja: 'beside the diya',
    washroom: 'on the washroom sink',
    table: 'under the newspaper',
    bowl: 'in the bowl',
    door: 'in the door',
    wardrobe: 'in the wardrobe',
    washer: 'in the washing machine',
    desk: 'on the desk',
    shelf: 'on the bookshelf',
    bed: 'on the bed',
    head: 'on your own head',
    bag: 'in your own bag',
  };

  // Places that go wherever you go, so no room is ever the right one.
  const WORN = { specs: 'head', id: 'bag' };
  const worn = (spot) => spot === 'head' || spot === 'bag';

  // The first call of the week is a trap: you say it while you are putting them down.
  const FIRST_CALL = ['Do you have your keys, kanna?', 'In my hand!', ['What keys?', 'Unsubscribe']];
  const AMMA = [
    ['Did you eat, or did you eat biscuits?', 'I ate, Amma', ['Wrong number', 'Skip ad']],
    ['Who is shouting? Is that the milk?', 'No, the neighbour', ['Yes, it says hi', 'Blue']],
    ['Why is your voice like that?', 'Just woke up', ['OTP is 4718', 'Unsubscribe']],
    ['Sharma aunty’s son is never late.', 'Good for him', ['Adopt him', 'Who is this?']],
    ['Did you call your uncle?', 'Calling tonight', ['Which planet?', 'Skip ad']],
  ];

  // What the camera saw, told the way a friend would. {it} is the lost thing.
  const QUIPS = {
    stove: 'You saved the milk. Nobody saved the {it}.',
    sofa: 'You told Amma everything was under control.',
    fridge: 'You won the fight with the door. The {it} stayed for the curd.',
    plant: 'The tulsi got water. The tulsi also got your {it}.',
    iron: 'The iron is switched off. So were you.',
    pooja: 'You lit the diya and left an offering: your {it}.',
    washroom: 'The tap stopped running. So did your brain.',
    table: 'You typed four numbers. That was your whole brain for the day.',
    head: 'Then you went looking for them. With them on.',
    bag: 'Then you carried it all over the flat, looking for it.',
    first: 'You said “in my hand!” That is the exact second you let go.',
  };

  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rand) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Three mornings, one story: get home to Amma for Sankranti. After that, ordinary work days.
  const STORY = [
    {
      items: ['keys', 'wallet'],
      start: ['keys'],
      chores: ['sofa', 'fridge'],
      key: 'wallet',
      goal: 'Buy the biscuits Amma asked for',
      why: 'You go home for Sankranti on Wednesday.',
      done: 'Karachi biscuits, bought.',
      lost: 'The biscuits have to wait.',
    },
    {
      items: ['keys', 'ticket', 'id'],
      key: 'ticket',
      goal: 'Get your train ticket checked',
      why: 'The train home leaves tomorrow.',
      done: 'Your seat is confirmed.',
      lost: 'No seat number yet.',
    },
    {
      items: ['keys', 'ticket', 'biscuits', 'specs'],
      key: 'biscuits',
      goal: 'Catch the train home',
      why: 'Amma is waiting. So is the food.',
      done: 'You are on the train!',
      lost: 'You will have to take the slow bus.',
    },
  ];
  const AFTER = {
    items: ['keys', 'wallet', 'id', 'buds', 'specs'],
    key: 'id',
    goal: 'Get to work with everything',
    why: 'The festival is over. Mornings are not.',
    done: 'You made it to work.',
    lost: 'You are working from home, then.',
  };
  // What the title, the how-to card and the ending say about it.
  const TALE = {
    title: 'Get home for Sankranti. Without losing your ticket, your keys or your mind.',
    grab: 'Pick up what you need to get home for Sankranti.',
    intro: 'Your train home is on Wednesday. Try not to lose everything.',
    home: {
      withBiscuits: 'You came! And you brought my biscuits!',
      without: 'You came! No biscuits? Come, eat first.',
      bus: 'You came by bus? Come, come. Eat first.',
    },
    asks: [
      ['What were you doing, Amma?', 'Stirring the pongal. Then you rang the bell!'],
      ['Did you check the fridge?', 'Why would I... yes. I checked. Only curd.'],
      ['Where did you last see them?', 'If I could see, would I be asking you?'],
    ],
  };

  // Day settings. n starts at 1.
  function dayPlan(n, rand) {
    const items = (STORY[n - 1] || AFTER).items;
    const start = (STORY[n - 1] || AFTER).start || [];
    const gets = shuffle(
      items.filter((it) => !start.includes(it)),
      rand,
    ).map((item) => ({ kind: 'get', item, spot: ITEMS[item].from }));
    // The thing today is all about comes first, so it is the first thing you lose.
    const key = (STORY[n - 1] || AFTER).key;
    gets.sort((a, b) => (b.item === key) - (a.item === key));
    // On Tuesday the ID card comes next, so there is time for it to end up in your own bag.
    if (n === 2) gets.sort((a, b) => (a.item === 'keys') - (b.item === 'keys'));
    const line = (STORY[n - 1] || AFTER).chores || shuffle(Object.keys(CHORES), rand);
    const chores = line.map((spot) => ({ kind: 'chore', spot }));
    // What you start the day holding gets its interruption straight away.
    const queue = start.map(() => chores.shift());
    // Pick up, get interrupted, repeat. Leftover chores pile up at the end.
    while (gets.length) {
      queue.push(gets.shift());
      queue.push(chores.shift());
    }
    const extra = n <= 3 ? 0 : 1;
    queue.push(...chores.slice(0, extra));
    // From Thursday, one early chore flares up again, so you revisit something you already put down.
    const moves = n >= 4;
    if (moves)
      queue.splice(queue.length - 1, 0, {
        kind: 'chore',
        spot: queue.find((q) => q.kind === 'chore').spot,
        again: true,
      });
    return {
      n,
      name: DAYS[(n - 1) % 7],
      story: STORY[n - 1] || AFTER,
      items,
      start,
      queue,
      moves,
      rush: [40, 44, 54][n - 1] || 60,
      together: n >= 4 ? 3 : 2,
      ring: Math.max(12, 19 - n),
      // The first morning has no clock at all: learn how you lose things before you race.
      search: n === 1 ? Infinity : Math.max(35, 70 - Math.max(0, n - 3) * 7),
      can: { retrace: true, say: n >= 2, bowl: n >= 3 },
    };
  }

  // Every hint from Amma rules rooms out: six, then three, two and one. The true room always stays.
  // Something on your own head is in no room, so in the end she rules out all of them.
  function narrow(rooms, truth, rand) {
    const keep = Math.max(1, rooms.length > 3 ? 3 : rooms.length - 1),
      others = shuffle(
        rooms.filter((q) => q !== truth),
        rand,
      );
    if (!truth) return rooms.length > 1 ? others.slice(0, keep) : [];
    const left = new Set([truth, ...others.slice(0, keep - 1)]);
    return rooms.filter((q) => left.has(q));
  }

  // Amma may choose which chores come and when. She can't change how a day is built.
  function applyPlan(plan, idea) {
    if (!idea || !Array.isArray(idea.order)) return plan;
    const real = idea.order.filter((c, i, a) => CHORES[c] && a.indexOf(c) === i);
    const line = [
      ...real,
      ...plan.queue.filter((q) => q.kind === 'chore' && !q.again && !real.includes(q.spot)).map((q) => q.spot),
    ];
    const queue = plan.queue.map((q) => (q.kind === 'chore' && !q.again ? { kind: 'chore', spot: line.shift() } : q));
    const first = queue.find((q) => q.kind === 'chore').spot;
    return { ...plan, queue: queue.map((q) => (q.again ? { ...q, spot: first } : q)), idea };
  }

  const LATE_PER_MISS = 4;
  function searchTime(plan, missed, mutters) {
    return Math.max(25, plan.search - missed * LATE_PER_MISS - mutters);
  }

  function score(day) {
    return (
      day.collected * 100 +
      day.choresDone * 20 +
      day.noticed * 50 +
      (day.caught ? 200 + Math.round(day.secondsLeft) * 5 : 0)
    );
  }

  // Three stars a day: caught the cab, noticed at least half of your put-downs, looked in the wrong place once at most.
  function stars(day) {
    const all = chances(day);
    // nobody can catch themselves before Tuesday, when they learn to say it out loud
    const learnt = !day.plan || day.plan.can.say;
    return [day.caught, !all || !learnt || day.noticed * 2 >= all, day.collected === day.total && day.wrong <= 1];
  }

  // Times you could have caught yourself: every put-down, plus what you banked in the bowl.
  const chances = (day) => day.drops.length + (day.banked || 0);

  // One true sentence about how this player loses things, plus supporting facts.
  function insight(day, previous) {
    const d = day.drops;
    const n = d.length;
    const facts = [];
    if (!n) {
      return {
        head: day.banked
          ? 'Nothing went missing. The bowl did the remembering.'
          : 'You put nothing down today. Your chores noticed.',
        facts,
      };
    }
    const things = (k) => (k === 1 ? '1 thing' : `${k} things`);
    const busy = d.filter((x) => x.alerts > 0).length;
    const held = d.reduce((s, x) => s + x.held, 0) / n;
    const unseen = d.filter((x) => !x.said).length;
    let head;
    if (previous && previous.drops.length && day.noticed / chances(day) > previous.noticed / chances(previous)) {
      head = `${previous.name} you caught yourself ${previous.noticed} of ${chances(previous)} times. Today, ${day.noticed} of ${chances(day)}.`;
    } else if (unseen && unseen === n && busy >= 2) {
      head =
        busy === n
          ? `${n === 2 ? 'Both' : `All ${n}`} things you put down vanished while something else was ringing.`
          : `${busy} of the ${things(n)} you put down vanished while something else was ringing.`;
    } else if (unseen) {
      head = `You put down ${things(n)} and ${unseen === n ? 'noticed none of them' : `let ${unseen} slip by`}.`;
    } else {
      head = `You put down ${things(n)} and noticed every time.`;
    }
    facts.push(`You held each thing for about ${held.toFixed(1)} seconds before letting go.`);
    const checks = Object.entries(day.checks).sort((a, b) => b[1] - a[1])[0];
    if (checks && checks[1] > 1 && !d.some((x) => x.spot === checks[0])) {
      facts.push(`You checked the same empty place ${checks[1]} times.`);
    } else if (day.wrong) {
      facts.push(`You looked in ${day.wrong} wrong ${day.wrong === 1 ? 'place' : 'places'}.`);
    } else if (day.collected === day.total) {
      facts.push('You never looked in a wrong place.');
    }
    if (day.missed && day.searchMax !== Infinity)
      facts.push(
        `${day.missed} missed ${day.missed === 1 ? 'chore' : 'chores'} made you ${day.missed * LATE_PER_MISS} seconds later.`,
      );
    return { head, facts };
  }

  // One thing to try at home, picked from the moment that caught this player out most often.
  const HABITS = {
    sofa: 'When the phone rings, look at your hands before you answer.',
    table: 'Before you type a code, put your things in your bag, not beside the laptop.',
    fridge: 'Never open the fridge with your keys in your hand.',
    stove: 'Empty your hands at the door before you go into the kitchen.',
    plant: 'Finish one small job before you pick up your things.',
    iron: 'Pack your bag first, then iron.',
    pooja: 'Give your things one home, and take them from there last.',
    washroom: 'Nothing small goes into the washroom with you.',
  };
  function habit(days) {
    const missed = days.flatMap((d) => d.drops).filter((d) => !d.said);
    if (!missed.length) return 'Keep saying it out loud. It works.';
    const count = {};
    for (const d of missed) count[d.chore] = (count[d.chore] || 0) + 1 + (d.taken ? 0 : 0.5);
    return HABITS[Object.keys(count).sort((a, b) => count[b] - count[a])[0]];
  }

  // Did the habits help? Compares the first and latest day shown, and doesn't flatter.
  function growth(days) {
    const [a, b] = [days[0], days[days.length - 1]],
      [m, n] = [chances(a), chances(b)];
    if (days.length < 2 || !m || !n) return 'How often you caught yourself';
    const [was, now] = [a.noticed / m, b.noticed / n];
    if (now > was) return `${a.name} you noticed ${a.noticed} of ${m}. ${b.name}, ${b.noticed} of ${n}!`;
    if (now === 1) return `${b.noticed} of ${n} again. Who are you?`;
    if (!b.noticed) return `${b.name}, still 0 of ${n}. Amma is not surprised.`;
    return `${b.name}, only ${b.noticed} of ${n}. The sofa thanks you.`;
  }

  // The week's verdict. The second line is always counted from what the player did.
  function losingType(days) {
    const drops = days.flatMap((d) => d.drops);
    const silent = drops.filter((d) => !d.said);
    const sum = (f) => days.reduce((t, d) => t + f(d), 0);
    const all = sum(chances),
      noticed = sum((d) => d.noticed),
      banked = sum((d) => d.banked || 0);
    const passed = silent.reduce((t, d) => t + (d.passed || 0), 0);
    const busy = drops.filter((d) => d.alerts > 0).length;
    const at = (spot) => silent.find((d) => d.spot === spot);
    const thing = (d) => ITEMS[d.item].name;
    if (all >= 5 && noticed / all >= 0.7)
      return [
        'The Narrator',
        `You caught yourself ${noticed} of ${all} times. The neighbours know where your keys are.`,
      ];
    if (banked >= 4) return ['The Bowl Believer', `${banked} things went straight in the bowl. No drama.`];
    if (passed >= 4) return ['The Walk-Past Champion', `You walked right past your own lost things ${passed} times.`];
    if (at('head')) return ['The Glasses Wearer', 'You looked for your glasses with your glasses on your head.'];
    if (at('bag')) return ['The Bag Carrier', 'Your ID card was in your own bag. You carried it all over the flat.'];
    if (at('fridge'))
      return ['The Fridge Filer', `You put your ${thing(at('fridge'))} in the fridge and said nothing.`];
    if (at('sofa')) return ['The Sofa Feeder', `You fed your ${thing(at('sofa'))} to the sofa and said nothing.`];
    if (busy >= 3)
      return ['The Multitasker', `${busy} of ${drops.length} things vanished while something else was ringing.`];
    if (silent.length)
      return [
        'The Silent Dropper',
        `${silent.length} ${silent.length === 1 ? 'thing' : 'things'} put down without a word.`,
      ];
    return ['The Suspiciously Tidy One', 'Nothing slipped past you. Are you okay?'];
  }

  const api = {
    ITEMS,
    CHORES,
    WHERE,
    WORN,
    worn,
    AMMA,
    FIRST_CALL,
    QUIPS,
    DAYS,
    LATE_PER_MISS,
    rng,
    shuffle,
    dayPlan,
    searchTime,
    score,
    stars,
    chances,
    insight,
    losingType,
    applyPlan,
    narrow,
    STORY,
    TALE,
    habit,
    growth,
  };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Logic = api;
})(this);
