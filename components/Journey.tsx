"use client";

/**
 * The whole journey of one person, on one page.
 *
 * Before the draw:  welcome -> letter -> (send ritual) -> sent
 * After the draw:   summons -> errands      (adults with errands)
 *                   waiting                 (children, and adults with no errands)
 *
 * The scene never leaves the screen. The caravan walks as the person
 * advances, and reaches the end of the road when everything is done.
 */
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useCallback, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { addWish, markBought, removeWish, reopenLetter, sendLetter, setShop } from "@/app/actions";
import { WISHLIST_GOAL } from "@/lib/config";
import { burst, burstFrom, buzz, sound } from "@/lib/fx";
import { euros } from "@/lib/format";
import { drawPool, giftStatus, parseLink, parsePrice, shopName } from "@/lib/rules";
import type { ErrandView, JourneyData, WishView } from "@/lib/view";
import { Note } from "./Controls";
import { Errands } from "./Errands";
import { Quill } from "./icons";
import { Letter, WishNote } from "./Letter";
import { Summons } from "./Rituals";
import { Countdown, Scene, Stage, TopBar } from "./Scene";

type SceneName = "welcome" | "letter" | "sent" | "summons" | "errands" | "waiting" | "blank";

type WishChange =
  | { kind: "add"; wish: WishView }
  | {
      kind: "shop";
      id: string;
      url: string | null;
      shop: string;
      shippingDays: number | null;
      place: string | null;
      status: WishView["status"];
    }
  | { kind: "remove"; id: string };

function applyWishChange(wishes: WishView[], change: WishChange): WishView[] {
  switch (change.kind) {
    case "add":
      return [...wishes, change.wish];
    case "shop":
      return wishes.map((w) =>
        w.id === change.id
          ? {
              ...w,
              url: change.url,
              shop: change.shop,
              shippingDays: change.shippingDays,
              place: change.place,
              status: change.status,
            }
          : w,
      );
    case "remove":
      return wishes.filter((w) => w.id !== change.id);
  }
}

/** The order of the journey. A later scene comes from below, an earlier one from above. */
const ORDER: SceneName[] = ["welcome", "letter", "sent", "summons", "errands", "waiting", "blank"];

/**
 * A scene change is one movement, like a scroll: the old page leaves at one
 * edge while the new one comes in from the other, at the same speed.
 */
const screen = () => (typeof window === "undefined" ? 900 : window.innerHeight);
const travel = { type: "spring" as const, stiffness: 170, damping: 26 };
/**
 * Pages travel up and down, like the caravan. One step is different: from the
 * welcome to the letter the pages move sideways, as a page that turns. Nothing
 * goes up to the star there.
 */
type Move = { dir: number; side: boolean };
const page = {
  from: ({ dir, side }: Move) => (side ? { x: `${dir * 100}vw`, y: 0 } : { x: 0, y: dir * screen() }),
  here: { x: 0, y: 0, transition: travel },
  gone: ({ dir, side }: Move) =>
    side ? { x: `${-dir * 100}vw`, transition: travel } : { y: -dir * screen(), transition: travel },
};

export function Journey({ data }: { data: JourneyData }) {
  const { token } = data;
  const [, startTransition] = useTransition();
  const [wishes, changeWishes] = useOptimistic(data.wishes, applyWishChange);
  const [errands, toggleErrand] = useOptimistic(data.errands, (list: ErrandView[], id: string) =>
    list.map((e) => (e.id === id ? { ...e, bought: !e.bought } : e)),
  );
  const [sent, setSent] = useOptimistic(data.sent);

  const [started, setStarted] = useState(false);
  const [ritual, setRitual] = useState(false);
  const [letterKey, setLetterKey] = useState(0);
  const [flare, setFlare] = useState(false);
  const [revealed, setRevealed] = useState<boolean | null>(null);
  const [openWish, setOpenWish] = useState<WishView | null>(null);
  // The wish that was just deleted. A line on the letter offers to put it back.
  const [undo, setUndo] = useState<{ wish: WishView; index: number } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [flowOpen, setFlowOpen] = useState(false);
  const [showLetter, setShowLetter] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const drawn = data.drawId !== null;
  const revealKey = `amigo:visto:${token}`;

  // The reveal plays once for each draw, on each device.
  useEffect(() => {
    if (!data.drawId) {
      setRevealed(false);
      return;
    }
    let seen = false;
    try {
      seen = window.localStorage.getItem(revealKey) === data.drawId;
    } catch {
      // Private mode: the reveal plays again. That is fine.
    }
    setRevealed(seen);
  }, [data.drawId, revealKey]);

  const flareStar = useCallback(() => {
    setFlare(true);
    setTimeout(() => setFlare(false), 1700);
  }, []);

  const rules = { reyes: data.reyes, today: data.today, maxPriceCents: data.maxPriceCents };
  const ready = drawPool(wishes).length;
  const boughtCount = errands.filter((e) => e.bought).length;
  const allBought = errands.length > 0 && boughtCount === errands.length;

  let scene: SceneName;
  if (!drawn) {
    // The letter stays until its envelope reaches the star.
    scene = ritual ? "letter" : sent ? "sent" : wishes.length === 0 && !started ? "welcome" : "letter";
  } else if (data.isChild || data.errands.length === 0) {
    scene = "waiting";
  } else if (revealed === null) {
    scene = "blank";
  } else {
    scene = revealed ? "errands" : "summons";
  }

  let progress: number;
  if (!drawn) {
    const written = Math.min(wishes.filter((w) => w.status === "ok").length, WISHLIST_GOAL);
    progress = scene === "sent" ? 0.5 : scene === "welcome" ? 0.02 : 0.06 + (0.34 * written) / WISHLIST_GOAL;
  } else if (scene === "waiting") {
    progress = data.daysLeft === 0 ? 1 : 0.74;
  } else {
    progress = 0.5 + (0.5 * boughtCount) / Math.max(1, errands.length);
  }

  // Forward in the journey, the next page comes from below. Back, from above.
  const lastScene = useRef(scene);
  const move = useRef<Move>({ dir: 1, side: false });
  if (lastScene.current !== scene) {
    move.current = {
      dir: ORDER.indexOf(scene) >= ORDER.indexOf(lastScene.current) ? 1 : -1,
      side: scene === "welcome" || lastScene.current === "welcome",
    };
  }
  const sceneMotion = { variants: page, custom: move.current, initial: "from", animate: "here", exit: "gone" };

  // Each scene starts at the top of the page.
  useEffect(() => {
    if (lastScene.current !== scene) window.scrollTo({ top: 0 });
    lastScene.current = scene;
  }, [scene]);

  // Actions. Each one shows its result at once and saves in the background.

  function add(title: string, price: string, link?: string, days?: number, place?: string) {
    const cents = parsePrice(price) ?? 0;
    const url = link ? parseLink(link) : null;
    const shippingDays = url && days !== undefined ? days : null;
    const street = url ? null : place?.trim() || null;
    const status = giftStatus({ priceCents: cents, shippingDays, url }, rules);
    setFlowOpen(false);
    // From now on the page is the letter, also when it has no wish.
    setStarted(true);
    setProblem(null);
    buzz(8);
    sound.tick();
    if (status === "ok") {
      // The new line is written, then its star lands: dust, a bell and a short buzz.
      setTimeout(() => {
        burstFrom(document.querySelector(".paper ol > li:last-child .sticker"), 16, 0.8);
        sound.star();
        buzz([10, 40, 16]);
      }, 950);
    }
    startTransition(async () => {
      changeWishes({
        kind: "add",
        wish: {
          id: `nuevo-${Date.now()}`,
          title: title.trim().replace(/\s+/g, " "),
          priceCents: cents,
          url,
          shop: url ? shopName(url) : "",
          shippingDays,
          place: street,
          status,
        },
      });
      const result = await addWish(token, title, price, url ? link : undefined, shippingDays ?? undefined, street ?? undefined);
      if (!result.ok) setProblem(result.error);
    });
  }

  function saveShop(wish: WishView, link: string | null, days: number | null, place: string | null) {
    const url = link ? parseLink(link) : null;
    if (link && !url) return;
    const shippingDays = url ? days : null;
    const street = url ? null : place?.trim() || null;
    const status = giftStatus({ priceCents: wish.priceCents, shippingDays, url }, rules);
    setOpenWish(null);
    setProblem(null);
    if (wish.status !== "ok" && status === "ok") {
      // The star of this wish turns gold: dust, a bell and a short buzz.
      setTimeout(() => {
        burstFrom(document.querySelector(`[data-wish="${wish.id}"] .sticker`), 16, 0.8);
        sound.star();
        buzz([10, 40, 16]);
      }, 800);
    }
    startTransition(async () => {
      changeWishes({ kind: "shop", id: wish.id, url, shop: url ? shopName(url) : "", shippingDays, place: street, status });
      const result = await setShop(token, wish.id, url ? link : null, shippingDays, street);
      if (!result.ok) setProblem(result.error);
    });
  }

  function remove(wish: WishView) {
    setOpenWish(null);
    setProblem(null);
    // For a few seconds the person can take it back.
    clearTimeout(undoTimer.current);
    setUndo({ wish, index: Math.max(0, wishes.findIndex((w) => w.id === wish.id)) });
    undoTimer.current = setTimeout(() => setUndo(null), 6000);
    startTransition(async () => {
      changeWishes({ kind: "remove", id: wish.id });
      const result = await removeWish(token, wish.id);
      if (!result.ok) setProblem(result.error);
    });
  }

  /** Writes the deleted wish on the letter again. */
  function restore() {
    if (!undo) return;
    const { wish } = undo;
    clearTimeout(undoTimer.current);
    setUndo(null);
    add(wish.title, String(wish.priceCents / 100), wish.url ?? undefined, wish.shippingDays ?? undefined, wish.place ?? undefined);
  }

  function send() {
    setProblem(null);
    setRitual(true);
    startTransition(async () => {
      setSent(true);
      const result = await sendLetter(token);
      if (!result.ok) {
        // The letter comes back: a fresh Letter shows it again, with the reason.
        setRitual(false);
        setLetterKey((k) => k + 1);
        setProblem(result.error);
      }
    });
  }

  const endRitual = useCallback(() => {
    setRitual(false);
    flareStar();
  }, [flareStar]);

  function reopen() {
    setStarted(true);
    startTransition(async () => {
      setSent(false);
      const result = await reopenLetter(token);
      if (!result.ok) setProblem(result.error);
    });
  }

  const reveal = useCallback(() => {
    try {
      if (data.drawId) window.localStorage.setItem(revealKey, data.drawId);
    } catch {
      // See above.
    }
    setRevealed(true);
  }, [data.drawId, revealKey]);

  function toggle(errand: ErrandView) {
    const completes = !errand.bought && boughtCount + 1 === errands.length;
    if (completes) {
      // The last gift: the kings arrive, the star answers.
      flareStar();
      setTimeout(() => {
        const star = document.querySelector(".scene-star svg")?.getBoundingClientRect();
        if (star) burst(star.left + star.width / 2, star.top + star.height * 0.42, 50, 1.5);
        sound.magic();
        buzz([14, 60, 14, 60, 30]);
      }, 350);
    }
    startTransition(async () => {
      toggleErrand(errand.id);
      const result = await markBought(token, errand.id, !errand.bought);
      if (!result.ok) setProblem(result.error);
    });
  }

  const onPaper = (scene === "letter" && !ritual) || scene === "errands";

  return (
    <MotionConfig reducedMotion="user">
      <Scene progress={progress} flare={flare} dim={onPaper} />

      <Stage>
        <TopBar />
        <AnimatePresence mode="popLayout" initial={false} custom={move.current}>
          {scene === "welcome" && (
            <motion.section key="welcome" className="hero" {...sceneMotion}>
              <h1 className="display">Hola, {data.name}</h1>
              <Countdown days={data.daysLeft} />
              {/* A tap shows the letter. No question opens by itself. */}
              <motion.button
                type="button"
                className="blank-letter"
                data-hot="true"
                onClick={() => {
                  buzz(10);
                  sound.tick();
                  setStarted(true);
                }}
                animate={{ y: [0, -6, 0] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
                whileTap={{ scale: 0.97 }}
              >
                Escribe tu carta a los Reyes
                <span className="dot" aria-hidden="true">
                  <Quill size={24} />
                </span>
              </motion.button>
            </motion.section>
          )}

          {scene === "letter" && (
            <motion.section key="letter" {...sceneMotion}>
              <div className="greeting fades">
                <h1 className="display">Hola, {data.name}</h1>
                <Countdown days={data.daysLeft} />
              </div>
              {problem && (
                <p className="night-note" role="alert" style={{ margin: "0 6px 16px", color: "#ffb59c" }}>
                  {problem}
                </p>
              )}
              <Letter
                key={letterKey}
                name={data.name}
                wishes={wishes}
                ready={ready}
                maxPriceCents={data.maxPriceCents}
                onNew={() => setFlowOpen(true)}
                onOpen={setOpenWish}
                onRemove={remove}
                gone={undo}
                onUndo={restore}
                onSeal={send}
                onFlown={endRitual}
              />
            </motion.section>
          )}

          {scene === "sent" && (
            <motion.section key="sent" className="hero" {...sceneMotion}>
              <h1 className="display">Carta enviada</h1>
              <Countdown days={data.daysLeft} />
              <button type="button" className="penlink" onClick={reopen}>
                Cambiar algo
              </button>
            </motion.section>
          )}

          {scene === "summons" && (
            <motion.section key="summons" className="hero" data-center="true" {...sceneMotion}>
              <Summons
                title={`${data.name}, los Reyes te necesitan`}
                hint="Toca el sello"
                label="Romper el sello y ver tus encargos"
                sheetTitle="Encargos reales"
                onOpen={reveal}
              />
            </motion.section>
          )}

          {scene === "errands" && (
            <motion.section key="errands" {...sceneMotion}>
              <div className="greeting">
                <h1 className="display">{allBought ? "Todo listo" : `Hola, ${data.name}`}</h1>
                {allBought ? <p className="countdown">Feliz noche de Reyes</p> : <Countdown days={data.daysLeft} />}
              </div>
              {problem && (
                <p className="night-note" role="alert" style={{ margin: "0 6px 16px", color: "#ffb59c" }}>
                  {problem}
                </p>
              )}
              <Errands
                errands={errands}
                budgetCents={data.budgetCents}
                storageKey={`amigo:abiertos:${token}:${data.drawId}`}
                onToggle={toggle}
                onShowLetter={() => setShowLetter(true)}
              />
            </motion.section>
          )}

          {scene === "waiting" && (
            <motion.section key="waiting" className="hero" {...sceneMotion}>
              <h1 className="display">{data.isChild ? "Los Reyes ya tienen tu carta" : "Este año no tienes encargos"}</h1>
              <Countdown days={data.daysLeft} />
              <button type="button" className="penlink" onClick={() => setShowLetter(true)}>
                Ver mi carta
              </button>
            </motion.section>
          )}
        </AnimatePresence>
      </Stage>

      <WishNote
        open={flowOpen || openWish !== null}
        editing={openWish}
        reyes={data.reyes}
        today={data.today}
        maxPriceCents={data.maxPriceCents}
        onClose={() => {
          setFlowOpen(false);
          setOpenWish(null);
        }}
        onAdd={add}
        onSave={saveShop}
        onRemove={remove}
      />

      <Note open={showLetter} title="Tu carta" onClose={() => setShowLetter(false)}>
        <ul>
          {wishes.map((wish) => (
            <li key={wish.id} className="ledger-row">
              <span className="written" style={{ overflowWrap: "anywhere" }}>
                {wish.title}
              </span>
              <span className="written num">{euros(wish.priceCents)}</span>
            </li>
          ))}
        </ul>
      </Note>

    </MotionConfig>
  );
}
