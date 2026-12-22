// The phone line to Amma: talks to the Worker, records your voice, reads her answers aloud.
// If the line is down the game carries on without her, and never pretends a written line came from the AI.
(function (root) {
  // The Worker serves the game too, so the address is only needed on other hosts.
  const WORKER = 'https://oops-i-lost-it-again.sahitidomudala.workers.dev';
  const own = /\.workers\.dev$|^localhost$|^127\./.test(location.hostname);
  const base = own ? '' : WORKER;
  const possible = own || !!location.hostname; // opened as a file, the game plays without her
  let online = false;

  const $ = (id) => document.getElementById(id);
  async function post(path, body, seconds) {
    const stop = new AbortController(),
      timer = setTimeout(() => stop.abort(), seconds * 1000);
    try {
      const r = await fetch(base + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: stop.signal,
      });
      const data = await r.json();
      return r.ok ? data : { ...data, failed: r.status };
    } catch {
      return { failed: 1 };
    } finally {
      clearTimeout(timer);
    }
  }
  async function check() {
    if (!possible) return;
    try {
      online = (await fetch(base + '/api/hello')).ok;
    } catch {
      online = false;
    }
  }

  function speak(text) {
    if (!root.speechSynthesis || Sound.muted) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text),
      voices = speechSynthesis.getVoices();
    u.voice =
      voices.find((v) => /en[-_]IN/i.test(v.lang) && !/male|ravi|prabhat/i.test(v.name)) ||
      voices.find((v) => /en[-_]IN/i.test(v.lang)) ||
      null;
    u.lang = 'en-IN';
    u.rate = 1.08;
    u.pitch = 1.1;
    speechSynthesis.speak(u);
  }

  // ---------- the call screen ----------
  let call = null,
    said = [], // this call so far, so she can follow what "it" means
    recorder = null;
  const status = (s, mood = '') => {
    $('amma-status').textContent = s;
    $('call').dataset.mood = mood;
  };
  function line(who, text) {
    const p = document.createElement('p');
    p.className = who;
    p.textContent = text;
    $('amma-talk').append(p);
    $('amma-talk').scrollTop = 1e6;
  }
  function busy(on) {
    for (const el of $('call').querySelectorAll('#amma-text, #amma-ask, .quick button')) el.disabled = on;
    $('amma-mic').disabled = on;
  }

  // details: { missing, habits, onAnswer(answer), onClose() }
  function open(details) {
    call = details;
    said = [];
    $('amma-talk').replaceChildren();
    $('call').hidden = false;
    busy(false);
    status('The cab waits while you talk. Ask her anything.');
    const quick = $('amma-quick');
    quick.replaceChildren(
      ...details.missing.slice(0, 3).map((m) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = `Where ${m.many ? 'are' : 'is'} my ${m.name}?`;
        b.onclick = () => ask({ question: b.textContent });
        return b;
      }),
    );
    $('amma-text').value = '';
    if (matchMedia('(hover: hover)').matches) $('amma-text').focus();
  }
  function close() {
    if (!call) return;
    const done = call.onClose;
    call = null;
    if (recorder && recorder.state === 'recording') recorder.stop();
    $('call').hidden = true;
    done();
  }
  async function ask(body) {
    if (!call) return;
    const mine = call;
    busy(true);
    if (body.question) line('me', body.question);
    status(body.audio ? 'Amma is listening...' : 'Amma is thinking...', 'thinking');
    const facts = mine.missing.map(({ item, spot, chore, sight, passed }) => ({ item, spot, chore, sight, passed }));
    const r = await post('/api/amma', { ...body, missing: facts, habits: mine.habits, talk: said }, 14);
    if (call !== mine) return;
    if (body.audio && r.heard) line('me', r.heard);
    busy(false);
    if (r.say) {
      line('amma', r.say);
      said = [...said, { me: r.heard || body.question, amma: r.say }].slice(-4);
      status('Ask again, or hang up and go look.', 'talking');
      speak(r.say);
      const clue = mine.onAnswer(r);
      if (clue) line('clue', clue);
    } else if (r.failed === 422) status("She couldn't hear you. Try again, or type it.");
    else {
      online = false;
      status('The line is busy. Hang up and retrace your steps instead.');
    }
  }
  async function talk() {
    if (recorder && recorder.state === 'recording') return recorder.stop();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return status('No microphone here. Type to her instead.');
    }
    const parts = [],
      mine = call;
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => parts.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      $('amma-mic').textContent = 'Speak';
      if (!call || call !== mine) return;
      const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
      let text = '';
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
      ask({ audio: btoa(text) });
    };
    recorder.start();
    $('amma-mic').textContent = 'Done';
    status('Speak now, then press Done.', 'listening');
    const r = recorder;
    setTimeout(() => r.state === 'recording' && r.stop(), 7000);
  }

  $('amma-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('amma-text').value.trim();
    if (!q) return;
    $('amma-text').value = '';
    ask({ question: q });
  });
  $('amma-mic').addEventListener('click', talk);
  $('amma-end').addEventListener('click', close);
  $('call').addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
  });
  check();
  // One dropped call shouldn't lose her for the rest of the week.
  setInterval(() => online || check(), 15000);

  root.Amma = {
    open,
    close,
    speak,
    plan: (days, next) => (online ? post('/api/plan', { days, next }, 20) : Promise.resolve({ failed: 1 })),
    get online() {
      return online;
    },
    get onCall() {
      return !!call;
    },
  };
})(this);
