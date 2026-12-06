# Amigo invisible de Reyes

A gift exchange for a family, as one animated night of Reyes.

- Each person opens a personal link and writes a letter to the Kings: what they want and the price. Where to buy each gift is optional: a shop in the street, a link to a web shop with its shipping time, or nothing.
- The admin adds the people, sets each budget, and starts the draw.
- The draw gives each person 2 or 3 gifts from their letter. It tells each buyer what to buy. No buyer goes over budget.
- Children write a letter and receive gifts. They do not buy and they have no budget.

The interface is in Spanish. The code and its comments are in English.

## Deploy on Vercel

1. Put this folder in a GitHub repository.
2. In Vercel, create a project from that repository. Keep the default settings.
3. In the project, open **Storage**. Add a **Neon** Postgres database and connect it to the project. Vercel adds `DATABASE_URL` to the project.
4. In **Settings > Environment Variables**, add `ADMIN_PASSWORD` with the password you want for `/admin`. This is necessary: a deployed site has no default password, and `/admin` stays locked until you set one.
5. Deploy the project again, so it reads the two variables.
6. Open `https://your-domain/admin` and enter the password.

The app creates its tables on the first request. There is no migration step.

### Check after the first deploy

1. Add one person in `/admin`. If the page shows an error about `DATABASE_URL`, step 3 or step 5 is not complete.
2. Tap **Enlace** for that person and open the link.
3. Write one wish. Reload the page. The wish must still be there.

## Run on your computer

```bash
npm install
npm run dev
```

Open `http://localhost:3000/admin`. The password is `reyes-magos` unless you set `ADMIN_PASSWORD`.

With no `DATABASE_URL`, the app uses a Postgres engine that runs inside Node.js and saves to `.data/`. You do not install a database. Delete `.data/` to start again.

## Tests

```bash
npm test
```

The tests cover three things:

- `lib/allocate.test.ts`: the draw. One test compares 600 random families with an exhaustive search: the draw must find a solution when one exists, must refuse when none exists, and must give the highest possible number of gifts. Set `ROUNDS=6000` for a longer run.
- `lib/rules.test.ts`: dates, the price limit, late gifts, and how the app reads prices and links.
- `lib/store.test.ts`: every database statement, on a real Postgres engine in memory.

## The rules of the draw

The draw always obeys these rules:

1. Each person receives 2 or 3 gifts from their own letter.
2. No person buys their own gift.
3. Children do not buy. An adult with a budget of 0 does not buy.
4. No buyer spends more than their budget.

Then it tries to do these things, in this order:

1. Give 3 gifts to as many people as possible.
2. Make all buyers use a similar share of their budget.
3. Give each person gifts from different buyers.
4. Stay random.

A gift goes into the draw when it has a name and a price. A gift from a web shop goes in only if it arrives before Reyes. A gift above the price limit goes in only if the person has fewer than 3 gifts within the limit.

If the draw is not possible, the admin page says why. For example: a person has fewer than 2 valid gifts, or the total budget is too small.

## Dates

- A gift must arrive the day before Reyes.
- The last day to buy a gift is that day minus its shipping time. A gift with no web shop has no shipping time.
- A gift is late when fewer than 2 days remain before its last day to buy.
- All dates use the `Europe/Madrid` time zone.

You can change these values in `lib/config.ts`.

## Privacy

- A personal link contains 96 random bits. A person who has the link can read and change that letter. Send each link only to its owner.
- A person sees only their own errands. They never see who buys their gifts.
- The admin page hides who buys what. The admin must select **Ver quién compra qué** to see it.
- Pages ask search engines not to list them.

## Project map

```
app/
  actions.ts          every change to the data; checks the link token or the admin cookie
  admin/page.tsx      the admin page
  p/[token]/page.tsx  the personal page
  globals.css         the design system (see DESIGN.md)
components/
  Journey.tsx         the scenes of one person and the moves between them
  Scene.tsx           the night: sky, star, dunes, caravan
  SceneCanvas.tsx     stars, snow, shooting stars, gold dust
  Letter.tsx          the letter and the note for the shop
  Errands.tsx         what a person buys
  Rituals.tsx         the envelope: send and reveal
  Controls.tsx        hold-to-seal, red dot, the question note
  admin/Ledger.tsx    family, rules and draw
lib/
  allocate.ts         the draw
  rules.ts            dates, prices, gift status
  store.ts            database reads and writes
  db.ts               database connection and tables
  view.ts             data for each page
  fx.ts               gold dust, sound, vibration
  config.ts           numbers you can change
  auth.ts             admin password and cookie
```
