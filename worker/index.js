// Small Cloudflare Worker: serves the game and gives Amma a voice through Workers AI.
import {
  ammaPrompt,
  askChecked,
  checkAmma,
  checkPlan,
  clean,
  planPrompt,
  readDays,
  readMissing,
  readTalk,
} from './amma.js';
import Logic from '../js/logic.js';

// Tried in order, so one busy model doesn't leave the player on hold.
const TALKERS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-3.1-8b-instruct-fp8-fast'];
const LISTENER = '@cf/openai/whisper-large-v3-turbo';
const PAGES = 'https://sahitidomudala-hub.github.io';
const MAX_BODY = 900_000;

const textOf = (r) => {
  if (r == null || typeof r === 'string') return r;
  const choice = r.choices && r.choices[0];
  return r.response ?? (choice && (choice.message ? choice.message.content : choice.text)) ?? '';
};

const within = (promise, ms) => {
  let timer;
  const late = new Promise((_, no) => (timer = setTimeout(() => no(new Error('too slow')), ms)));
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};

// patience: how long one model gets before the next one is tried
async function think(env, messages, check, max_tokens, patience) {
  const notes = [];
  for (const model of TALKERS) {
    const started = Date.now();
    try {
      const out = await within(
        askChecked(
          async (m) =>
            textOf(
              await env.AI.run(model, {
                messages: m,
                max_tokens,
                temperature: 0.7,
                chat_template_kwargs: { enable_thinking: false },
              }),
            ),
          messages,
          check,
        ),
        patience,
      );
      if (!out.problem) return { ...out, model, ms: Date.now() - started };
      notes.push(`${model}: ${out.problem}`);
    } catch (e) {
      notes.push(`${model}: ${e.message}`);
    }
  }
  console.log('no usable answer', notes.join(' | '));
  return null;
}

async function hear(env, audio) {
  const r = await env.AI.run(LISTENER, {
    audio,
    language: 'en',
    initial_prompt: 'Amma, where are my keys, wallet, ticket, biscuits, ID card, earphones, glasses?',
  });
  return clean(r && r.text, 160);
}

async function amma(env, body) {
  const missing = readMissing(body.missing);
  if (!missing.length) return [400, { error: 'nothing is missing' }];
  let question = clean(body.question, 160);
  if (!question && typeof body.audio === 'string') question = await hear(env, body.audio);
  if (!question) return [422, { error: 'heard nothing' }];
  const out = await think(
    env,
    ammaPrompt(question, missing, clean(body.habits, 200), readTalk(body.talk)),
    (raw) => checkAmma(raw, missing, question),
    160,
    6000,
  );
  return out ? [200, { ...out, heard: question }] : [503, { error: 'line busy', heard: question }];
}

async function plan(env, body) {
  const days = readDays(body.days);
  if (!days.length) return [400, { error: 'no days yet' }];
  const next = Logic.DAYS.includes(body.next) ? body.next : 'tomorrow';
  const out = await think(env, planPrompt(days, next), (raw) => checkPlan(raw, days), 420, 9000);
  return out ? [200, out] : [503, { error: 'line busy' }];
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/hello')
      return Response.json({ ok: true }, { headers: { 'Access-Control-Allow-Origin': '*' } });
    const route = { '/api/amma': amma, '/api/plan': plan }[url.pathname];
    if (!route) return env.ASSETS.fetch(request);

    const origin = request.headers.get('Origin');
    const allowed = !origin || origin === url.origin || origin === PAGES;
    const headers = {
      'Access-Control-Allow-Origin': origin === PAGES ? PAGES : url.origin,
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'POST',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    };
    const reply = (status, data) => Response.json(data, { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: allowed ? 204 : 403, headers });
    if (request.method !== 'POST' || !allowed) return reply(403, { error: 'not allowed' });
    const raw = await request.text();
    if (raw.length > MAX_BODY) return reply(413, { error: 'too long' });
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return reply(400, { error: 'bad request' });
    }
    try {
      return reply(...(await route(env, body || {})));
    } catch (e) {
      console.log('failed', e.message);
      return reply(503, { error: 'line busy' });
    }
  },
};
