# Noche de Reyes

The design system of this app. The source of truth is `app/globals.css`.

## The idea

The app is one quiet scene, not a set of screens. It is the night of 5 January: a star, light snow, two dunes, and three kings who walk across the ground.

A few paper objects sit in front of that scene: the letter, a sheet that comes up from the bottom for one question, and an envelope. The person only touches paper.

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

- Every dialog is a standard bottom sheet. It comes up from the bottom edge, it has the full width of a phone, and it is as high as its content. On a wide screen it is a dialog in the middle.
- A sheet has three parts: the top edge (handle, back, close), the content, and the foot. The actions are always in the foot, at the bottom of the sheet: "Borrar" on the left, the action on the right. A delete action is never at the top of a sheet.
- When the phone keyboard opens, the sheet goes up with it, so the foot is right above the keys. When the keyboard closes, the sheet comes down with it. This is the only time that a sheet changes place.
- The questions of a wish have one frame: the top edge (48px), a title (36px), two lines of context (52px), a body (144px) and the foot (48px). The body is three answers of 48px, or a line to write on (48px) and two lines for a hint. So the sheet has the same height for every question, for a new wish and for a change.
- A title is one line. Context and hints can use two lines, so long words are not cut after one line.
- A short screen (620px or less) uses a smaller frame: one line of context and answers of 44px.
- A sheet with a list scrolls in its middle part when the list is long. The top edge and the foot stay.
- A sheet opens only when the person taps an action. No sheet opens by itself when a page opens.
- Every question works the same way: give an answer, then touch the action in the foot ("Siguiente", or "Añadir" and "Guardar" on the last question). A tap on an answer only ticks it. The action has no wax until there is an answer.
- The first visit shows the welcome: a large greeting and one card, "Escribe tu carta a los Reyes". A tap shows the letter. The two pages move sideways, as a page that turns. All other pages travel up and down.
- The way to send the letter is always in view. When the letter is ready, the envelope waits in a dock at the bottom edge of the screen, with the words "Enviar la carta" and "Mantén pulsado". A hold makes the envelope grow and go to the middle of the screen.
- A line that comes or goes on the paper opens or closes its own space with a short movement. It never pushes the rest in one jump.
- A hint that is sometimes there has its space kept when it is not.

## Objects

- **Paper** (`.paper`): a straight ruled sheet with a margin line. Stars and tick boxes go in the margin. One shadow (`--lift`).
- **Sheet** (`.note`): plain paper that comes up from the bottom edge, for one question or a short list. Its top edge has a small handle: a swipe down closes the sheet. Back is on the left of the top edge, close on the right. A tap outside or Escape closes it too. It is built on the Drawer of Base UI (`@base-ui/react`), which does the focus, the scroll lock, the swipe and the phone keyboard. We only give it our paper.
- **Welcome card** (`.blank-letter`): a plain card with one sentence and the red dot. It floats a little.
- **Send dock** (`.send-dock`): a band at the bottom edge of the screen, in the color of the ground. It holds the small envelope and its words. The letter scrolls behind it.
- **Fairness score** (admin, after the draw): a number from 0 to 100 and one word. 70 points are for the money (every person spends the same part of their own budget) and 30 points are for the gifts (every person gets the same number). Below it, one row for each person: what they spend, their budget, and a bar.
- **Red dot** (`.dot`): the one shape that means "touch here to go on". It has an icon, and words next to it when the action needs a name.
- **Errand** (`.errand`): a gift to buy is two lines, the gift with its price and who it is for. The box in the margin ticks it. Only one gift at a time shows the line with the shop and the last day: the next one to buy, or the one the person taps.
- **Choice list** (`.choice`): a short list with a hand-drawn box. One tap ticks a box. The action in the foot sends the answer.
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

A scene change is one movement, like a scroll: the old page leaves at the top while the new one comes in from the bottom, at the same speed. Going back does the opposite. The questions of a sheet move the same way, from right to left. A sheet comes up from the bottom edge and goes back down.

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
