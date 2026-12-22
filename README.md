# Oops, I Lost It Again

A hidden object game where **you're the one who hid everything**. A game about attention, disguised as a game about lost keys.

**Play it:** https://sahitidomudala-hub.github.io/Oops-I-Lost-it-Again/ (browser, desktop or phone, no install)

Made for LARPATHON, 22 December 2026: *turn your real problem into a playable game.*

## The real problem

I lose small things around the house all the time. My glasses turn up on top of my own head, and my earphones turn up between the sofa cushions. I always say "I just had it!", and I did. I just never noticed putting it down, because something else had my attention.

## How the game plays

1. **Collect your things** before the cab comes. A checklist ticks them off.
2. **Chores interrupt you.** Each one needs your hands, so your character quietly puts something down. The game never tells you.
3. **The cab arrives** and the ticks turn into question marks. Everything you put down has vanished from view.
4. **Call Amma** if you can't remember. Ask in your own words, by voice or typing.
5. **CCTV shows the moment you did it:** what you were doing, where your cursor was, how long the thing sat in plain sight and how often you walked past it.

Monday shows the problem. Tuesday adds a habit, **say it out loud**. Wednesday adds another, **the key bowl by the door**. The week ends with your "losing type" and one habit to try at home, picked from what caught you out most. From Thursday you also start moving your own things without noticing, until you miss the cab.

## What the AI does

Amma is a language model with a job in the game, not a chatbot on the side.

- **She jogs your memory.** She gets the real log of your morning: what you were doing when you put each thing down, how long it was in view and how often you passed it. She asks the question that makes you remember. She doesn't tell you the place.
- **She hears you.** Press Speak and a speech model turns your question into text.
- **She plans your next day.** While you watch the CCTV she studies the log, names your weak spot, puts the chores that catch you out first, and writes the question she'll ring you with.

**The game never trusts her answers blindly** (`worker/amma.js`):

- A hint that names any hiding place is sent back to the model with the reason. This also stops her inventing a place.
- She may confirm a place only if you guessed it correctly. The rules check the guess, not the model.
- A plan may only use real chores, and every day still follows the same rules. A plan that quotes a number missing from the log is refused.
- If a model fails twice, the next one is tried. If they all fail, the game says the line is busy and offers "retrace your steps". It never shows a written line as if the AI had said it.

Models, all on the Cloudflare Workers AI free allowance: Gemma 4 26B for Amma, Llama 3.1 8B as her backup, and Whisper large v3 turbo for speech. Her voice is your browser's own speech. The game uses no API keys.

## Controls

| | Mouse or touch | Keyboard |
| --- | --- | --- |
| Walk | Click where you want to go | Arrow keys or WASD |
| Do a chore, search a place | Click it | Stop next to it, then Space |
| Answer choices | Click | 1, 2, 3 |
| Say it out loud | Button | Q |
| Call Amma | Button | E |
| Retrace steps (when Amma can't be reached) | Button | R |
| Sound on or off | Button | M |

## Scoring

100 for each thing you leave with, 50 for each time you catch yourself, 20 for each chore, and 200 plus 10 a second for catching the cab. A missed chore makes you 2 seconds later.

## Puzzles and checks

There is no hand-made puzzle file. Each day is generated from a seed, and pressing **Play** gives everyone the same week on the same date, so results can be compared. **New week** is random.

`npm test` checks 2,700 generated days: every item appears once, every pickup is followed by a chore, and chores don't repeat except for the planned Thursday revisit. It also checks that the reports only say things that are true of your play, and that Amma's bad answers are refused.

## Tech

Plain JavaScript, one canvas and one small Cloudflare Worker, with no libraries and no build step. All art is drawn in code and all sound is synthesised in the browser. It was built with help from Claude.

```
js/logic.js      rules, day generator, scoring, reports (tested)
js/art.js        the flat, the items, the character
js/audio.js      music and sound effects
js/amma.js       the phone call: text, microphone, her voice
js/game.js       walking, chores, search, CCTV, screens, input
worker/amma.js   Amma's prompts and the checks on her answers (tested)
worker/index.js  the server: two small endpoints and the models
```

To run it without the AI, open `index.html`. To run it all, use `npx wrangler dev` with a free Cloudflare account.

## Known limits

- Amma shares one free daily allowance between all players. When it runs out she stops answering until the next day, and the game carries on.
- On a phone it plays best in landscape.
- The flat has one layout. What changes is where your things end up.
- Your best score is saved only in your own browser.

The Baloo 2 font is by Ek Type, under the SIL Open Font License (`fonts/OFL.txt`).
