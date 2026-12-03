"use client";

/**
 * The whole journey of one person, on one page.
 *
 * Before the draw:  welcome -> letter -> (send ritual) -> sent
 * After the draw:   summons -> errands      (adults with errands)
 *                   waiting                 (children, and adults with no errands)
 *
 * The scene never leaves the screen. The caravan walks as the person
 * advances, and reaches the village when everything is done.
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
import { Letter, ShopNote, WishFlow } from "./Letter";
import { Summons } from "./Rituals";
import { Countdown, Scene, Stage, TopBar } from "./Scene";

type SceneName = "welcome" | "letter" | "sent" | "summons" | "errands" | "waiting" | "blank";

type WishChange =
  | { kind: "add"; wish: WishView }
  | { kind: "shop"; id: string; url: string; shop: string; shippingDays: number; status: WishView["status"] }
  | { kind: "remove"; id: string };

function applyWishChange(wishes: WishView[], change: WishChange): WishView[] {
  switch (change.kind) {
    case "add":
      return [...wishes, change.wish];
    case "shop":
      return wishes.map((w) =>
        w.id === change.id
          ? { ...w, url: change.url, shop: change.shop, shippingDays: change.shippingDays, status: change.status }
          : w,
      );
    case "remove":
      return wishes.filter((w) => w.id !== change.id);
  }
}

const sceneMotion = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -12, transition: { duration: 0.2 } },
  transition: { duration: 0.45, ease: [0.2, 0.8, 0.2, 1] as [number, number, number, number] },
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

  // Each scene starts at the top of the page.
  const lastScene = useRef(scene);
  useEffect(() => {
    if (lastScene.current !== scene) window.scrollTo({ top: 0 });
    lastScene.current = scene;
  }, [scene]);

  // Actions. Each one shows its result at once and saves in the background.

  function add(title: string, price: string, link?: string, days?: number) {
    const cents = parsePrice(price) ?? 0;
    const url = link ? parseLink(link) : null;
    const complete = url !== null && days !== undefined;
    const status = complete ? giftStatus({ priceCents: cents, shippingDays: days, url }, rules) : "incomplete";
    setFlowOpen(false);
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
          shippingDays: complete ? days : null,
          status,
        },
      });
      const result = await addWish(token, title, price, complete ? link : undefined, complete ? days : undefined);
      if (!result.ok) setProblem(result.error);
    });
  }

  function saveShop(wish: WishView, link: string, days: number) {
    const url = parseLink(link);
    if (!url) return;
    const status = giftStatus({ priceCents: wish.priceCents, shippingDays: days, url }, rules);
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
      changeWishes({ kind: "shop", id: wish.id, url, shop: shopName(url), shippingDays: days, status });
      const result = await setShop(token, wish.id, link, days);
      if (!result.ok) setProblem(result.error);
    });
  }

  function remove(wish: WishView) {
    setOpenWish(null);
    setProblem(null);
    startTransition(async () => {
      changeWishes({ kind: "remove", id: wish.id });
      const result = await removeWish(token, wish.id);
      if (!result.ok) setProblem(result.error);
    });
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
      <Scene progress={progress} flare={flare} arrived={allBought || data.daysLeft === 0} dim={onPaper} />

      <Stage>
        <TopBar />
        <AnimatePresence mode="wait" initial={false}>
          {scene === "welcome" && (
            <motion.section key="welcome" className="hero" {...sceneMotion}>
              <h1 className="display">Hola, {data.name}</h1>
              <Countdown days={data.daysLeft} />
              <motion.button
                type="button"
                className="blank-letter"
                aria-label="Escribir mi carta a los Reyes"
                onClick={() => {
                  buzz(10);
                  sound.tick();
                  setStarted(true);
                  // The first question comes by itself: the person asked to write.
                  setTimeout(() => setFlowOpen(true), 1300);
                }}
                initial={{ rotate: -5 }}
                animate={{ rotate: [-5, -3.5, -5], y: [0, -6, 0] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
                whileTap={{ scale: 0.96 }}
              >
                <span>Escribe aquí tu carta a los Reyes</span>
                <Quill size={30} />
                <span className="pulse" style={{ right: 3, bottom: 1, left: "auto", top: "auto" }} />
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

      <WishFlow
        open={flowOpen && scene === "letter" && !ritual}
        reyes={data.reyes}
        today={data.today}
        maxPriceCents={data.maxPriceCents}
        onClose={() => setFlowOpen(false)}
        onDone={add}
      />

      <ShopNote
        wish={openWish}
        reyes={data.reyes}
        today={data.today}
        locked={drawn}
        onClose={() => setOpenWish(null)}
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
