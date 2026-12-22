# Oops, I Lost It Again

A hidden object game where **you're the one who hid everything**. A game about attention, disguised as a game about lost keys.

**Play it:** https://sahitidomudala-hub.github.io/Oops-I-Lost-it-Again/ (browser, desktop or phone, no install)

Made for LARPATHON, 22 December 2026: *turn your real problem into a playable game.*

## The real problem

I lose small things around the house all the time. My glasses turn up on top of my own head, and my earphones turn up between the sofa cushions. I always say "I just had it!", and I did. I just never noticed putting it down, because something else had my attention.

## How the game plays

| Part of the morning | What it feels like in real life | What you do about it |
| --- | --- | --- |
| **The rush** | You collect your things while the milk boils over, Amma calls and the laptop wants an OTP. Every chore needs your hands, so whatever you were holding gets put down there. The game never announces it. | Watch your own hands |
| **"Your cab is here!"** | Everything you put down disappears from view. You have a few seconds to find it all. | Remember, or retrace your steps |
| **CCTV** | Grainy footage shows you putting your wallet in the fridge while fighting the fridge door. | Laugh, then learn your habit |
| **The round report** | One true sentence about how you lose things, worked out from what you just did. | Beat yesterday's number |

Each day adds a habit that helps in real life:

- **Monday:** no help except retracing your steps.
- **Tuesday, say it out loud:** notice yourself putting something down, say where, and it stays marked.
- **Wednesday, the key bowl:** one fixed home by the door. It is always safe, but the walk costs time.
- **Thursday onwards:** you start picking things back up and moving them without noticing. Play until you miss the cab.

## Controls

| | Mouse or touch | Keyboard |
| --- | --- | --- |
| Walk | Click where you want to go | Arrow keys or WASD |
| Do a chore, search a place | Click it | Stop next to it, then Space |
| Answer choices | Click | 1, 2, 3 |
| Say it out loud | Button | Q |
| Retrace steps | Button | R |
| Sound on or off | Button | M |

## Scoring

100 for each thing you leave with, 50 for each time you catch yourself, 20 for each chore, and 200 plus 10 a second for catching the cab. A missed chore makes you 2 seconds later.

## Puzzles and checks

There is no hand-made puzzle file. Each day is generated from a seed, and pressing **Play** gives everyone the same week on the same date, so results can be compared. **New week** is random.

`npm test` checks 2,700 generated days: every item appears once, every pickup is followed by a chore, and chores don't repeat except for the planned Thursday revisit. It also checks that the round report only says things that are true of the round.

## Tech

Plain JavaScript and one canvas, with no libraries and no build step. All art is drawn in code and all sound is synthesised in the browser. No AI model runs in the game. It was built with help from Claude.

```
js/logic.js   rules, day generator, scoring, round report (tested)
js/art.js     the flat, the items, the character
js/audio.js   music and sound effects
js/game.js    walking, chores, search, CCTV, screens, input
```

To run it locally, open `index.html`.

## Known limits

- On a phone it plays best in landscape.
- The flat has one layout. What changes is where your things end up.
- Your best score is saved only in your own browser.

The Baloo 2 font is by Ek Type, under the SIL Open Font License (`fonts/OFL.txt`).
