import test from 'node:test';
import assert from 'node:assert';
import worker from '../worker/index.js';
import { checkAmma } from '../worker/amma.js';

const missing = [
  { item: 'keys', spot: 'fridge', chore: 'fridge', sight: 20, passed: 2 },
  { item: 'buds', spot: 'sofa', chore: 'sofa', sight: 9, passed: 0 },
];
const call = async (path, body, answers) => {
  const asked = [];
  const env = {
    AI: {
      run: async (model, input) => {
        asked.push({ model, input });
        const a = answers.shift();
        if (a instanceof Error) throw a;
        return a;
      },
    },
    ASSETS: { fetch: () => new Response('page') },
  };
  const r = await worker.fetch(
    new Request(`https://game.test${path}`, { method: 'POST', body: JSON.stringify(body) }),
    env,
  );
  return { status: r.status, out: await r.json(), asked };
};
const say = (s, item = 'keys') => ({ response: JSON.stringify({ item, say: s }) });

test('Amma answers from the log', async () => {
  const r = await call('/api/amma', { question: 'where are my keys', missing }, [
    say('What was beeping at you, kanna?'),
  ]);
  assert.equal(r.status, 200);
  assert.equal(r.out.item, 'keys');
  assert.match(r.asked[0].input.messages[1].content, /fighting the fridge door/);
});

test('a hint that names the place is sent back to the model', async () => {
  const r = await call('/api/amma', { question: 'where are my keys', missing }, [
    say('In the fridge!'),
    say('Something was beeping, no?'),
  ]);
  assert.equal(r.out.say, 'Something was beeping, no?');
  assert.equal(r.out.tries, 2);
});

test('a place she makes up is refused too, and the next model is tried', async () => {
  const r = await call('/api/amma', { question: 'help', missing }, [
    say('Under the bed'),
    say('On the table'),
    say('Who called you, kanna?', 'buds'),
  ]);
  assert.equal(r.out.say, 'Who called you, kanna?');
  assert.notEqual(r.asked[0].model, r.asked[2].model);
});

test('she may confirm a place only when the player guessed it right', async () => {
  const good = await call('/api/amma', { question: 'is it in the fridge?', missing }, [say('Yes, the fridge! Go!')]);
  assert.equal(good.out.say, 'Yes, the fridge! Go!');
  assert.match(good.asked[0].input.messages[1].content, /guessed the right place/);
  const bad = await call('/api/amma', { question: 'is it on the bed?', missing }, [
    say('Yes, the bed!'),
    say('Yes, the bed!'),
    say('Yes, the bed!'),
    say('Yes, the bed!'),
  ]);
  assert.equal(bad.status, 503, 'no scripted line is passed off as hers');
});

test('voice goes through speech recognition first', async () => {
  const r = await call('/api/amma', { audio: 'AAAA', missing }, [
    { text: 'Amma where are my earphones' },
    say('Who were you talking to?', 'buds'),
  ]);
  assert.equal(r.out.heard, 'Amma where are my earphones');
  assert.equal(r.out.item, 'buds');
});

const days = [
  { name: 'Monday', caught: false, drops: [{ item: 'keys', chore: 'sofa', said: false, busy: true, passed: 2 }] },
];
const plan = (over) => ({
  response: JSON.stringify({
    weak: 'You drop things when I call',
    say: 'You forget everything when I call. So I will call first.',
    order: ['sofa', 'table', 'iron', 'stove', 'garage'],
    call: { question: 'Did you eat?', right: 'Yes, Amma', wrong: ['A biscuit tin', 'Tuesday'] },
    ...over,
  }),
});

test('a plan keeps only real chores', async () => {
  const r = await call('/api/plan', { days, next: 'Tuesday' }, [plan()]);
  assert.deepEqual(r.out.order, ['sofa', 'table', 'iron', 'stove']);
  assert.equal(r.out.call.right, 'Yes, Amma');
});

test('a plan that quotes a made-up number is sent back', async () => {
  const r = await call('/api/plan', { days, next: 'Tuesday' }, [plan({ say: 'You lost 47 things!' }), plan()]);
  assert.equal(r.out.tries, 2);
});

test('when every model fails the game is told so', async () => {
  const r = await call('/api/plan', { days }, [new Error('quota'), new Error('quota')]);
  assert.equal(r.status, 503);
});

test('Amma may not say no to a right guess', () => {
  const missing = [{ item: 'keys', spot: 'stove' }];
  const guess = 'Are my keys near the stove?';
  assert.ok(checkAmma({ item: 'keys', say: 'Aiyo, no! Think again.' }, missing, guess).problem);
  assert.equal(
    checkAmma({ item: 'keys', say: 'Yes! Run and look, kanna.' }, missing, guess).say,
    'Yes! Run and look, kanna.',
  );
});

test('Amma remembers the call so far, trimmed to the last few turns', async () => {
  const talk = Array.from({ length: 9 }, (_, i) => ({
    me: `question ${i}`,
    amma: i === 8 ? 'x'.repeat(900) : 'Think, kanna.',
  }));
  const r = await call('/api/amma', { question: 'was it before that?', missing, talk: [...talk, null, 'junk'] }, [
    say('Yes, just before. What was beeping?'),
  ]);
  const seen = r.asked[0].input.messages[1].content;
  assert.match(seen, /question 8/);
  assert.doesNotMatch(seen, /question 5/);
  assert.ok(seen.length < 2000);
});

test('a right guess in everyday words is a right guess', () => {
  const atStove = [{ item: 'wallet', spot: 'stove' }];
  const no = { item: 'wallet', say: 'No, kanna. Look where you were busy.' };
  for (const q of ['Is it next to the milk?', 'near the pan?', 'by the burner'])
    assert.ok(checkAmma(no, atStove, q).problem);
});
