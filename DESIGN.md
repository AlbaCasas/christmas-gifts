# Noche de Reyes

The design system of this app. The source of truth is `app/globals.css`.

## The idea

The app is one quiet scene, not a set of screens. It is the night of 5 January: a star, light snow, two dunes, and three kings who walk across the ground.

A few paper objects sit in front of that scene: the letter, a small note for one question, and an envelope. The person only touches paper.

## Rules

0. A person who has never seen the app must know what to touch. The next thing to touch has a slow ring. Nothing else has one.
1. Show, do not tell. If a state can be seen (a gold star, a tick, a struck line), do not add words for it.
2. One thing happens at a time. A question appears when the one before it has an answer.
3. Each surface has one flat color. The sky is the only gradient, and it has two stops.
4. Nothing is decoration. No texture, no tilted sheets, no tape, no glow, no light rays. If an element does not help the person do something, remove it.
5. The paper is always in front of the scene. The scene never covers what the person reads or writes.
6. Motion has a cause. An element moves because the person did something, or because it is part of the weather.
7. Things move, they do not fade. A page, a note or a question comes in from an edge and leaves at an edge. Opacity is only for the dark layer behind a note.
8. No middle dots, no emoji, no borders around controls.

## Color

| Token | Value | Use |
|---|---|---|
| `--sky-top`, `--sky-low` | `#070d26`, `#13225a` | The sky |
| `--ground-far`, `--ground` | `#182a63`, `#0a1232` | The far dune and the near ground |
| `--gold` | `#f0c24b` | The star, the caravan, the ring on the night |
| `--on-night`, `--on-night-soft` | `#ffffff`, `#c5cfee` | Words on the sky |
| `--paper` | `#fbf5e6` | Every sheet of paper |
| `--ink`, `--pencil` | `#23201c`, `#6c6359` | Handwriting, and the smaller notes |
| `--lacre` | `#c41230` | The red dot, the wax seal, and every line that asks the person for something |
| `--pine` | `#1c6b3b` | A tick, and "it arrives on time" |
| `--star` | `#e9b320` | The star of a wish that is ready |
| `--env-*` | four tones | The faces of the envelope |

Red has one meaning: "this needs you". Green has one meaning: "done". All text passes WCAG AA on its ground.

## Type

| Role | Family | Use |
|---|---|---|
| Display | Yeseva One | Words on the sky |
| Hand | Kalam 300, 400, 700 | Everything on paper, and hints on the sky |
| Text | Figtree | The countdown and the brand |

There are seven sizes, and no others:

| Token | Size | Use |
|---|---|---|
| `--t-display` | 40 to 58px | The main words on the night |
| `--t-display-small` | 30 to 40px | The greeting over a sheet of paper |
| `--t-title` | 22 to 26px | The title of a sheet or a note, in bold handwriting |
| `--t-body` | 22px | Handwriting |
| `--t-small` | 18px | Pencil notes, hints, links and the word next to an action |
| `--t-ui` | 16px | The countdown and small words on the night |
| `--t-caption` | 13px | The brand |

The letter is ruled every 38px (`--rule`), and every line of text on it sits on that grid.

The red dot has two sizes: `--dot` (40px) for an action, and `--dot-small` (28px) in the margin of the paper or inside a line.

Next loads the fonts early (`app/layout.tsx`) and gives each one a fallback of the same width, so the words do not move when the real font arrives.

## Nothing jumps

- The note has one frame for every question: a title (34px), one line of context (32px) and a body (132px). The body is three answers of 44px, or a line to write on (48px), a hint (36px) and the action (48px). The note has the same size and the same place for a new wish and for a change. The action is always in the same place.
- A title, a line of context and a hint are one line each. Long text ends with three dots.
- A line that comes or goes on the paper opens or closes its own space with a short movement. It never pushes the rest in one jump.
- A hint that is sometimes there has its space kept when it is not.

## Objects

- **Paper** (`.paper`): a straight ruled sheet with a margin line. Stars and tick boxes go in the margin. One shadow (`--lift`).
- **Note** (`.note`): a plain sheet for one question. It sits near the top of the screen, so the phone keyboard never covers it. Back and close are at its top.
- **Red dot** (`.dot`): the one shape that means "touch here to go on". It has an icon, and words next to it when the action needs a name.
- **Errand** (`.errand`): a gift to buy is two lines, the gift with its price and who it is for. The box in the margin ticks it. Only one gift at a time shows the line with the shop and the last day: the next one to buy, or the one the person taps.
- **Choice list** (`.choice`): a short list with a hand-drawn box. One tap ticks a box.
- **Hand link** (`.penlink`): words with one line under them, for the less important actions.
- **Wax seal** (`.wax`, `.seal`, `.mini-seal`): the red dot with a crown, for the big moments: the draw, the sealed envelope, a sealed errand.
- **Envelope** (`.envelope`): the two ceremonies, send and reveal. The small sheet inside has the person's own words on it.
- **Hold ring** (`.hold-hint`, `.hold-ring`): a ring that fills means "press and hold". Next to the words it fills in a slow loop, and the letter dips into the envelope at the same time: the gesture shows itself. During the hold the same ring fills on the envelope, and the wax seal forms inside it.
- **Ring** (`.pulse`, `data-hot`): the slow ring around the next thing to touch. Gold on the night, red on paper.

## Motion

| Token | Value | Use |
|---|---|---|
| `--quick` | 140ms | Press feedback |
| `--calm` | 320ms | A state change |
| `--slow` | 900ms | The scene reacts |
| `--pop` | spring curve | A star lands |

A scene change is one movement, like a scroll: the old page leaves at the top while the new one comes in from the bottom, at the same speed. Going back does the opposite. The questions of the note move the same way, from right to left.

Ceremonies last under 3 seconds. The person controls the send ceremony with the hold: the letter lifts and slides in, the flap closes, the wax grows, the crown is pressed in. If the person lets go, everything goes back. The envelope waits above the finger, so the hand never covers it. Then it flies to the star in a curve and leaves gold dust behind it.

The reveal ends with the sheet coming out of the envelope toward the person. The sheet has the same title as the page that follows.

A hold always has a fallback: two short taps play the ceremony, a keyboard holds with Enter or Space, and a screen reader starts it with one action.

The weather (snow, small stars, a shooting star, the walk of the camels) runs all the time and is slow. All of it is small, white or gold, and sharp.

When a sheet of paper is on screen, the scene steps back: the star gets smaller and the caravan hides.

With `prefers-reduced-motion`, the weather stops and ceremonies become a short fade. The journey and its states do not change.

## Sound and vibration

Short synthesized sounds mark five moments: a wish lands, a star turns gold, the seal presses, the envelope flies, something is revealed. The control at the top right turns sound off, and the app remembers it.

Vibration follows the hold and each tick. Phones that do not support it ignore it.

## Origin

The first version of this system started from the Airbnb file in `VoltAgent/awesome-design-md`. What remains from it: the 4px spacing base, the discipline of one accent color (here, paper and one red), and the rule of generous touch targets. The scene, the paper and the controls are specific to this app.
