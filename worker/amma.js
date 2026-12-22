// Amma's brain: builds the prompts, and checks every answer before the game may use it.
// Nothing here trusts the model. It can be charming, but it can't invent a fact or give away a hiding place.
import Logic from '../js/logic.js';

const { ITEMS, CHORES } = Logic;

export const LINES = 140;

// Any of these words would give the game away.
const PLACES = {
  fridge: ['fridge', 'refrigerator', 'freezer', 'curd'],
  stove: ['stove', 'milk pan', 'kitchen', 'counter', 'gas'],
  sofa: ['sofa', 'couch', 'cushion'],
  plant: ['tulsi', 'plant', 'pot', 'balcony'],
  iron: ['ironing', 'iron board'],
  pooja: ['pooja', 'puja', 'diya', 'shelf', 'temple'],
  washroom: ['washroom', 'bathroom', 'sink', 'basin', 'tap'],
  table: ['table', 'newspaper', 'laptop'],
  head: ['head', 'forehead', 'hair', 'face', 'wearing', 'mirror'],
  bag: ['bag', 'backpack', 'handbag', 'purse'],
  door: ['door', 'lock'],
  bed: ['bed', 'pillow', 'blanket'],
  desk: ['desk'],
  shelf: ['bookshelf', 'book'],
  wardrobe: ['wardrobe', 'cupboard'],
  washer: ['washing machine'],
  rooms: ['living room', 'bedroom', 'hall', 'room'],
};
const has = (text, word) => new RegExp(`\\b${word}s?\\b`, 'i').test(text);

export const placesIn = (text) => Object.keys(PLACES).filter((spot) => PLACES[spot].some((word) => has(text, word)));

// People guess in everyday words. These count as a guess, but Amma may still say them in a hint.
const GUESSES = {
  fridge: ['cold'],
  stove: ['milk', 'pan', 'flame', 'burner', 'cooking'],
  sofa: ['pillow', 'phone'],
  plant: ['mud', 'soil', 'flower', 'terrace'],
  iron: ['iron', 'shirt', 'plug'],
  pooja: ['god', 'match', 'matches', 'lamp', 'prayer'],
  washroom: ['toilet', 'shower', 'water tap'],
  table: ['otp', 'paper', 'computer', 'dining'],
  head: ['on me', 'on my own'],
  bag: ['purse', 'pocket', 'pouch'],
  bed: ['sheet', 'mattress'],
  desk: ['work table'],
  shelf: ['shelves'],
  wardrobe: ['almirah', 'jeans', 'clothes'],
  washer: ['washer', 'laundry'],
};
const guessesIn = (text) =>
  Object.keys(PLACES).filter((spot) => [...PLACES[spot], ...(GUESSES[spot] || [])].some((word) => has(text, word)));

export function clean(text, max = LINES) {
  return String(text == null ? '' : text)
    .replace(/[\u0000-\u001f<>*_`#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

// Models wrap JSON in all sorts of things. Take the first object that parses.
export function readJson(raw) {
  if (raw && typeof raw === 'object') return raw;
  const text = String(raw || '').replace(/<think>[\s\S]*?<\/think>/g, '');
  const from = text.indexOf('{'),
    to = text.lastIndexOf('}');
  if (from < 0 || to < from) return null;
  try {
    return JSON.parse(text.slice(from, to + 1));
  } catch {
    return null;
  }
}

// Keep only facts the rules recognise, whatever the browser sent.
export function readMissing(list) {
  return (Array.isArray(list) ? list : [])
    .filter((m) => m && ITEMS[m.item] && PLACES[m.spot])
    .slice(0, 5)
    .map((m) => ({
      item: m.item,
      spot: m.spot,
      doing: CHORES[m.chore] ? CHORES[m.chore].doing : null,
      sight: Math.min(99, Math.max(0, Math.round(+m.sight || 0))),
      passed: Math.min(20, Math.max(0, Math.round(+m.passed || 0))),
    }));
}

// The last few turns of this call. The browser sends them, so they are trimmed like everything else.
export function readTalk(list) {
  return (Array.isArray(list) ? list : [])
    .slice(-4)
    .map((t) => ({ me: clean(t && t.me, 160), amma: clean(t && t.amma) }))
    .filter((t) => t.me && t.amma);
}

export function ammaPrompt(question, missing, habits, talk = []) {
  const guess = guessesIn(question);
  const facts = missing.map((m) => {
    const said = guess.length
      ? guess.includes(m.spot)
        ? ' They guessed the right place for this one. Say YES and send them there.'
        : ' They guessed the wrong place for this one. Say no and hint again.'
      : '';
    return `- ${ITEMS[m.item].name} (id "${m.item}"): put down while they were ${m.doing || 'half asleep'}. ${Logic.worn(m.spot) ? 'It has been with them the whole time.' : `In plain sight for ${m.sight} seconds. Walked past it ${m.passed} times.`}${said}`;
  });
  return [
    {
      role: 'system',
      content: `You are Amma, a warm, sharp, teasing South Indian mother on the phone. Your grown-up child is coming home to you for Sankranti and you badly want them on that train. But they are late, and they can't find things they put down themselves. You remember what they were busy doing at the time.
Help them remember for themselves. Hint at WHAT THEY WERE DOING, never at the place.
Rules:
- One or two short sentences, under 22 words in total. Simple English, a light "kanna" or "aiyo" at most.
- Never name a room, a piece of furniture, an appliance or a hiding place, even if they beg.
- Use only the facts below. Never make up an event.
- If they guessed a place, the facts tell you if it is right. Answer that first: yes or no.
- Pick the one missing thing they asked about. If they didn't say, pick any.
- Remember what was already said in this call. Follow on from it, and give a new hint instead of repeating one.
- If they talk about something else, answer in a few words like a mother would, then get back to the search.
Reply with JSON only: {"item": "<id of the missing thing>", "say": "<what you say>"}`,
    },
    {
      role: 'user',
      content: `What you know:\n${facts.join('\n')}\n${habits ? `Their habits this week: ${habits}\n` : ''}${talk.length ? `\nThis call so far:\n${talk.map((t) => `They said: "${t.me}"\nYou said: "${t.amma}"`).join('\n')}\n` : ''}\nThey say now: "${question}"`,
    },
  ];
}

// Returns a safe reply, or the reason it can't be used.
export function checkAmma(raw, missing, question) {
  const out = readJson(raw);
  if (!out || !out.say) return { problem: 'Reply with the JSON object only.' };
  const say = clean(out.say);
  if (say.length < 4) return { problem: 'Say something.' };
  const right = guessesIn(question).filter((p) => missing.some((m) => m.spot === p));
  const leaked = placesIn(say).filter((p) => !right.includes(p));
  if (leaked.length)
    return { problem: `You named a place (${leaked.join(', ')}). Hint at what they were doing, with no places.` };
  // She may be answering about something else, so only check the thing she means.
  const meant = missing.find((m) => m.item === out.item);
  if (meant && right.includes(meant.spot) && /\b(no|not|nope|wrong)\b/i.test(say))
    return { problem: 'Their guess was right. Say yes and tell them to go and look.' };
  const known = missing.some((m) => m.item === out.item);
  return { say, item: known ? out.item : missing[0].item };
}

export function readDays(list) {
  return (Array.isArray(list) ? list : []).slice(-5).map((d) => ({
    name: Logic.DAYS.includes(d && d.name) ? d.name : 'Monday',
    caught: !!(d && d.caught),
    drops: (d && Array.isArray(d.drops) ? d.drops : [])
      .filter((x) => x && ITEMS[x.item] && CHORES[x.chore])
      .slice(0, 8)
      .map((x) => ({
        item: x.item,
        chore: x.chore,
        said: !!x.said,
        busy: !!x.busy,
        found: !!x.found,
        passed: Math.min(20, Math.max(0, Math.round(+x.passed || 0))),
      })),
  }));
}

export function planPrompt(days, next) {
  const log = days.map((d) => {
    const drops = d.drops.map(
      (x) =>
        `${ITEMS[x.item].name} put down while ${CHORES[x.chore].doing} (chore id "${x.chore}"), ${x.said ? 'noticed it' : 'did NOT notice'}${x.busy ? ', something else was ringing' : ''}, walked past it ${x.passed} times, ${x.found ? 'found' : 'never found'}`,
    );
    return `${d.name}, ${d.caught ? 'caught' : 'missed'} the cab: ${drops.join('; ') || 'put nothing down'}`;
  });
  return [
    {
      role: 'system',
      content: `You are Amma, a teasing, loving South Indian mother who secretly plans her grown-up child's chaotic mornings in a game about noticing where you put things.
Study how this player loses things. Find their weak spot, then plan ${next}'s interruptions to train exactly that.
Chore ids you can use: ${Object.keys(CHORES)
        .map((c) => `${c} (${CHORES[c].doing})`)
        .join(', ')}.
Reply with JSON only:
{"weak": "<their weak spot, under 9 words, starting with You>",
 "say": "<you telling them what you noticed and what you planned, under 24 words, funny, true to the log>",
 "order": [<all 8 chore ids, the ones that should catch them out first>],
 "call": {"question": "<a short question you'll phone them with, under 7 words>", "right": "<sensible answer, 1 to 3 words>", "wrong": ["<absurd answer, 1 to 3 words>", "<another absurd answer>"]}}
Use only what is in the log. Never make up an event or a number. Don't say "always" about something that happened once.`,
    },
    { role: 'user', content: `The log:\n${log.join('\n')}\n\nPlan ${next}.` },
  ];
}

export function checkPlan(raw, days) {
  const out = readJson(raw);
  if (!out || !out.say || !Array.isArray(out.order))
    return { problem: 'Reply with the JSON object only, with every field.' };
  const order = [...new Set(out.order)].filter((c) => typeof c === 'string' && Object.hasOwn(CHORES, c));
  if (order.length < 4) return { problem: 'order must list the chore ids given.' };
  const say = clean(out.say, 190);
  // A number she quotes has to be somewhere in the log.
  const known = new Set([
    '1',
    '2',
    '3',
    '8',
    '30',
    ...days.flatMap((d) => [d.drops.length, ...d.drops.map((x) => x.passed)]).map(String),
  ]);
  if ((say.match(/\d+/g) || []).some((n) => !known.has(n)))
    return { problem: 'You used a number that is not in the log.' };
  const plan = { say, weak: clean(out.weak, 70), order };
  const c = out.call;
  if (c && c.question && c.right && Array.isArray(c.wrong) && c.wrong.length >= 2) {
    const right = clean(c.right, 18),
      wrong = c.wrong.slice(0, 2).map((w) => clean(w, 18));
    if (right && wrong[0] && wrong[1] && new Set([right, ...wrong].map((w) => w.toLowerCase())).size === 3)
      plan.call = { question: clean(c.question, 44), right, wrong };
  }
  return plan;
}

// Ask, check, and give the model one chance to fix its mistake.
export async function askChecked(run, messages, check) {
  let problem = '';
  for (let tries = 0; tries < 2; tries++) {
    const raw = await run(
      problem ? [...messages, { role: 'user', content: `Not allowed: ${problem} Try again. JSON only.` }] : messages,
    );
    const out = check(raw);
    if (!out.problem) return { ...out, tries: tries + 1 };
    problem = out.problem;
  }
  return { problem };
}
