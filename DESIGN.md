# Noche de Reyes

The design system of this app. The source of truth is `app/globals.css`.

## The idea

The app is one living scene, not a set of screens. It is the night of 5 January: a star, falling snow, dunes, a village, and three kings who walk toward it.

Things on screen are objects from that night. A person writes on a sheet of ruled paper, closes it with a wax seal, and chooses a postage stamp. There are no cards, borders, pills, tabs or toolbars.

The caravan is the progress bar. It moves when the person completes a step, and it reaches the village when everything is done.

## Rules

0. A person who has never seen the app must know what to touch. The next thing to touch pulses; nothing else does.
1. Show, do not tell. If a state can be seen (a gold star, a rubber stamp, the caravan), do not add words for it.
2. One thing happens at a time. A question appears when the one before it has an answer.
3. Motion has a cause. An element moves because the person did something, or because it is part of the weather.
4. Color that carries meaning always comes with words or a shape.
5. No middle dots, no emoji, no gradients as decoration.

## Color

| Token | Value | Use |
|---|---|---|
| `--night-top` to `--night-low` | `#050a1f` to `#24377c` | The sky, dark at the top and lighter at the horizon |
| `--gold` | `#f0c24b` | The star, the caravan, lit windows, ready wishes |
| `--on-night`, `--on-night-soft` | `#ffffff`, `#c5cfee` | Words on the sky |
| `--paper` | `#fbf5e6` | Every sheet of paper |
| `--ink` | `#23201c` | Handwriting |
| `--pencil` | `#6c6359` | Notes under a line |
| `--lacre` | `#c41230` | Wax seals, and the question a wish still needs |
| `--pine` | `#1c6b3b` | Done: on time, bought |
| `--amber` | `#8a5a00` | Warning: above the price limit, buy soon |
| `--brick` | `#b03a0e` | Stop: late, error, remove |

All text passes WCAG AA on its ground.

## Type

| Role | Family | Use |
|---|---|---|
| Display | Yeseva One | Words on the sky, the rubber stamp, postage stamps |
| Hand | Kalam 300, 400, 700 | Everything on paper |
| Text | Figtree | The countdown and small labels on the sky |

Handwriting is 22px on a 38px line. The paper is ruled every 38px (`--rule`), and every line of text on paper sits on that grid.

## Objects

- **Paper** (`.paper`): ruled sheet with a red margin line. Stars and tick boxes sit in the margin. It is tilted by less than 1 degree.
- **Line** (`.line`): one item on the paper. A written line, then a pencil note under it.
- **Writing line** (`.hand-input`): an input with no box. The focus mark is a stroke of highlighter.
- **Open envelope** (`.send-trigger`): press and hold it to send the letter. The hold is the animation: the letter slides in, the flap closes, the wax seal presses. If the person lets go early, everything goes back. Then the envelope flies to the star.
- **Wax seal** (`.seal-hold`): the admin presses and holds it to start the draw. A gold ring fills and the phone vibrates in steps.
- **Gold pulse** (`.pulse`, `data-hot`): a slow ring marks the next thing to touch. Only one is on screen at a time.
- **Small seal** (`.seal-small`): confirm a small decision.
- **Pen link** (`.penlink`): a secondary action, written by hand with a pen stroke under it.
- **Postage stamps** (`.stamp`): choose one option. The chosen stamp turns dark and tilts.
- **Note** (`.note`): a slip of paper held by tape, for one question.
- **Rubber stamp** (`.rubber`): marks a gift as bought.
- **Envelope** (`.envelope`): the two ceremonies, send and reveal.

## Motion

| Token | Value | Use |
|---|---|---|
| `--quick` | 140ms | Press feedback |
| `--calm` | 320ms | A state change |
| `--slow` | 900ms | The scene reacts |
| `--pop` | spring curve | A star or a stamp lands |

Ceremonies last under 3 seconds. The person controls the send ceremony with the hold.

A hold always has a fallback: a keyboard holds with Enter or Space, and a screen reader starts the ceremony with one action.

The weather (snow, twinkling stars, star rays, shooting stars, the walk of the camels) runs all the time and is slow. Depth comes from layers that move at different speeds when the page scrolls or the pointer moves.

With `prefers-reduced-motion`, the weather stops and ceremonies become a short fade. The journey and its states do not change.

## Sound and vibration

Short synthesized sounds mark five moments: a wish lands, a star turns gold, the seal presses, the envelope flies, something is revealed. The button at the top right turns sound off, and the app remembers it.

Vibration follows the hold on the seal and the stamps. Phones that do not support it ignore it.

## Origin

The first version of this system started from the Airbnb file in `VoltAgent/awesome-design-md`. What remains from it: the 4px spacing base, the white-on-one-accent discipline (here, paper and one red), and the rule of generous touch targets. The scene, the paper and the controls are specific to this app.
