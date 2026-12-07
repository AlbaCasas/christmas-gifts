"use client";

/**
 * The ledger of the royal postman: who is in the family, the two rules,
 * and the draw. It is written on the same ruled paper as the letters.
 */
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { addPerson, removePerson, runDraw, saveRules, setBudget, undoDraw } from "@/app/actions";
import { burst, buzz, sound } from "@/lib/fx";
import { count, euros, listNames, longDay } from "@/lib/format";
import type { AdminData, AdminPerson } from "@/lib/view";
import { SealHold, SealSmall, TickBox } from "../Controls";
import { ArrowRight, Check, Crowns, Plus, WishStar } from "../icons";

const paperIn = (delay: number) => ({
  initial: { y: 50, opacity: 0 },
  animate: { y: 0, opacity: 1 },
  transition: { type: "spring" as const, stiffness: 130, damping: 19, delay },
});

// ---------- Family ----------

function metaFor(person: AdminPerson, drawn: boolean): { text: string; tone?: "pine" } {
  if (drawn) {
    const receives = `Recibe ${person.receives}`;
    if (person.isChild || person.toBuy === 0) return { text: receives };
    return { text: `${receives}, compra ${person.toBuy} por ${euros(person.spendsCents)}` };
  }
  const money = person.isChild ? "Solo recibe" : euros(person.budgetCents);
  if (person.letter === "sent") return { text: `${money}, carta enviada`, tone: "pine" };
  if (person.letter === "writing") return { text: `${money}, ${count(person.ready, "regalo listo", "regalos listos")}` };
  return { text: `${money}, sin carta todavía` };
}

export function Family({ people, drawn }: { people: AdminPerson[]; drawn: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function share(person: AdminPerson) {
    buzz(10);
    const url = `${window.location.origin}/p/${person.token}`;
    const text = `${person.name}, escribe aquí tu carta a los Reyes`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text, url });
        return;
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      sound.tick();
      setCopied(person.id);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      setProblem(`No se pudo copiar. El enlace es ${url}`);
    }
  }

  return (
    <motion.article className="paper" {...paperIn(0.1)}>
      <h2 className="paper-title">Familia</h2>
      <ul>
        <AnimatePresence initial={false}>
          {people.map((person) => {
            const meta = metaFor(person, drawn);
            return (
              <motion.li
                key={person.id}
                className="line"
                layout="position"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3 }}
              >
                {person.letter === "sent" && (
                  <span className="sticker" aria-hidden="true">
                    <WishStar size={26} />
                  </span>
                )}
                <div className="ledger-row">
                  <motion.span
                    className="written"
                    style={{ overflowWrap: "anywhere" }}
                    initial={{ clipPath: "inset(0 100% 0 0)" }}
                    animate={{ clipPath: "inset(0 0% 0 0)" }}
                    transition={{ duration: 0.5, ease: [0.3, 0, 0.3, 1] }}
                  >
                    {person.name}
                  </motion.span>
                  <span className="ledger-actions">
                    <button type="button" className="penlink" onClick={() => share(person)}>
                      {copied === person.id ? "Copiado" : "Enlace"}
                    </button>
                    {!drawn && (
                      <button
                        type="button"
                        className="penlink"
                        aria-expanded={editing === person.id}
                        aria-label={`Cambiar a ${person.name}`}
                        onClick={() => setEditing(editing === person.id ? null : person.id)}
                      >
                        Cambiar
                      </button>
                    )}
                  </span>
                  <span className="pencil" data-tone={meta.tone}>
                    {meta.text}
                  </span>
                </div>
                {editing === person.id && !drawn && (
                  <Editor person={person} onDone={() => setEditing(null)} onProblem={setProblem} />
                )}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      {!drawn && <NewPerson first={people.length === 0} />}
      {problem && (
        <p className="pencil" data-tone="brick" role="alert">
          {problem}
        </p>
      )}
    </motion.article>
  );
}

function Editor({
  person,
  onDone,
  onProblem,
}: {
  person: AdminPerson;
  onDone: () => void;
  onProblem: (text: string | null) => void;
}) {
  const [budget, setBudgetText] = useState(String(person.budgetCents / 100).replace(".", ","));
  const [sure, setSure] = useState(false);
  const [pending, startTransition] = useTransition();

  function save(event: FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await setBudget(person.id, budget);
      onProblem(result.ok ? null : result.error);
      if (result.ok) onDone();
    });
  }

  function remove() {
    if (!sure) {
      setSure(true);
      return;
    }
    startTransition(async () => {
      const result = await removePerson(person.id);
      onProblem(result.ok ? null : result.error);
    });
  }

  return (
    <form className="ledger-edit" onSubmit={save}>
      {person.isChild ? (
        <span className="pencil">Solo recibe regalos</span>
      ) : (
        <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <input
            className="hand-input num"
            style={{ width: 80 }}
            value={budget}
            onChange={(e) => setBudgetText(e.target.value)}
            inputMode="decimal"
            aria-label={`Presupuesto de ${person.name} en euros`}
          />
          <span className="written" aria-hidden="true">
            €
          </span>
        </span>
      )}
      {!person.isChild ? (
        <button type="submit" className="penlink" disabled={pending}>
          Guardar
        </button>
      ) : (
        <span />
      )}
      <button
        type="button"
        className="penlink"
        data-tone="danger"
        onClick={remove}
        disabled={pending}
      >
        {sure ? `Sí, quitar a ${person.name}` : "Quitar"}
      </button>
    </form>
  );
}

/** The next empty line of the ledger. Step one: the name. Step two: the budget, or "child". */
function NewPerson({ first }: { first: boolean }) {
  const [step, setStep] = useState<"name" | "budget">("name");
  const [name, setName] = useState("");
  const [budget, setBudgetText] = useState("");
  const [isChild, setIsChild] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const nameRef = useRef<HTMLInputElement>(null);
  const budgetRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step === "budget") budgetRef.current?.focus();
  }, [step]);

  const nameOk = name.trim().length > 0;
  const complete = nameOk && (isChild || budget.trim() !== "");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (step === "name") {
      if (!nameOk) return;
      buzz(6);
      setStep("budget");
      return;
    }
    if (!complete) return;
    startTransition(async () => {
      const result = await addPerson(name, budget, isChild);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      buzz(8);
      sound.tick();
      setName("");
      setBudgetText("");
      setIsChild(false);
      setError(null);
      setStep("name");
      setTimeout(() => nameRef.current?.focus(), 0);
    });
  }

  return (
    <form className="line" onSubmit={submit} noValidate>
      <div className="composer">
        {step === "name" ? (
          <input
            ref={nameRef}
            className="hand-input"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder={first ? "Un nombre…" : "Otro nombre…"}
            aria-label="Nombre"
            maxLength={40}
            autoComplete="off"
            enterKeyHint="next"
          />
        ) : (
          <button
            type="button"
            className="written"
            style={{ textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            onClick={() => {
              setStep("name");
              setTimeout(() => nameRef.current?.focus(), 0);
            }}
            aria-label={`Cambiar el nombre: ${name}`}
          >
            {name}
          </button>
        )}
        <div className="composer-price">
          {step === "budget" && !isChild && (
            <motion.span
              style={{ display: "flex", alignItems: "center", gap: 6 }}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25 }}
            >
              <input
                ref={budgetRef}
                className="hand-input num"
                value={budget}
                onChange={(e) => {
                  setBudgetText(e.target.value);
                  setError(null);
                }}
                placeholder="gasta"
                aria-label="Presupuesto en euros"
                inputMode="decimal"
                enterKeyHint="done"
                autoComplete="off"
              />
              <span className="written" aria-hidden="true">
                €
              </span>
            </motion.span>
          )}
          <button
            type="submit"
            className="dot"
            disabled={pending || (step === "name" ? !nameOk : !complete)}
            aria-label={step === "name" ? "Siguiente: el presupuesto" : "Añadir a la familia"}
          >
            {step === "name" ? <ArrowRight size={20} /> : <Plus size={20} />}
          </button>
        </div>
      </div>
      {step === "budget" ? (
        <label className="check-line">
          <input type="checkbox" checked={isChild} onChange={(e) => setIsChild(e.target.checked)} />
          <TickBox />
          Es un niño: recibe y no compra
        </label>
      ) : (
        <p className="pencil">&nbsp;</p>
      )}
      {error && (
        <p className="pencil" data-tone="brick" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

// ---------- Rules ----------

export function RulesPaper({
  reyes,
  maxPriceCents,
  autoMaxCents,
  manual,
  drawn,
}: {
  reyes: string;
  maxPriceCents: number;
  autoMaxCents: number;
  manual: boolean;
  drawn: boolean;
}) {
  const savedMax = manual ? String(maxPriceCents / 100).replace(".", ",") : "";
  const [day, setDay] = useState(reyes);
  const [editDay, setEditDay] = useState(false);
  const [max, setMax] = useState(savedMax);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const changed = day !== reyes || max.trim() !== savedMax;

  function submit(event: FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await saveRules(day, max);
      setError(result.ok ? null : result.error);
    });
  }

  return (
    <motion.article className="paper paper-gap" {...paperIn(0.2)}>
      <h2 className="paper-title">Reglas</h2>
      <form onSubmit={submit}>
        <label className="note-question" htmlFor="reyes">
          Día de Reyes
        </label>
        {editDay ? (
          <input
            id="reyes"
            type="date"
            className="hand-input"
            value={day}
            onChange={(e) => setDay(e.target.value)}
            required
            autoFocus
          />
        ) : (
          <div className="ledger-row">
            <span className="written">
              {longDay(day)} de {day.slice(0, 4)}
            </span>
            {!drawn && (
              <span className="ledger-actions">
                <button type="button" className="penlink" onClick={() => setEditDay(true)}>
                  Cambiar
                </button>
              </span>
            )}
          </div>
        )}
        <label className="note-question" htmlFor="max">
          Máximo por regalo
        </label>
        <div>
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input
              id="max"
              className="hand-input num"
              style={{ width: 70 }}
              value={max}
              onChange={(e) => setMax(e.target.value)}
              placeholder={autoMaxCents > 0 ? String(autoMaxCents / 100) : "0"}
              inputMode="decimal"
              disabled={drawn}
              aria-describedby="max-help"
            />
            <span className="written" aria-hidden="true">
              €
            </span>
          </span>
        </div>
        <p id="max-help" className="pencil" data-tone={error ? "brick" : undefined}>
          {error ??
            (manual
              ? "Deja el máximo vacío para calcularlo solo."
              : autoMaxCents > 0
                ? `Calculado con los presupuestos: ${euros(autoMaxCents)}.`
                : "Se calcula solo con los presupuestos.")}
        </p>
        {changed && !drawn && (
          <SealSmall type="submit" disabled={pending} icon={<Check size={24} />}>
            Guardar reglas
          </SealSmall>
        )}
      </form>
    </motion.article>
  );
}

// ---------- The draw ----------

/** The draw is instant. A short wait makes the moment feel like one. */
const MOMENT_MS = 1600;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function DrawPaper({
  drawn,
  waitingFor,
  blockers,
  notes,
  secret,
  showSecret,
  people,
  fairness,
  bought,
  total,
  peopleCount,
}: {
  drawn: boolean;
  waitingFor: string[];
  blockers: string[];
  notes: string[];
  secret: AdminData["secret"];
  showSecret: boolean;
  people: AdminPerson[];
  fairness: AdminData["fairness"];
  bought: number;
  total: number;
  peopleCount: number;
}) {
  const [pending, startTransition] = useTransition();
  const [problems, setProblems] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<"again" | "undo" | null>(null);

  function draw() {
    setConfirm(null);
    startTransition(async () => {
      const [result] = await Promise.all([runDraw(), wait(MOMENT_MS)]);
      setProblems(result.ok ? [] : result.problems);
      if (result.ok) {
        const star = document.querySelector(".scene-star svg")?.getBoundingClientRect();
        if (star) burst(star.left + star.width / 2, star.top + star.height * 0.42, 50, 1.5);
        sound.magic();
        buzz([14, 60, 14, 60, 30]);
      }
    });
  }

  function undo() {
    setConfirm(null);
    startTransition(async () => {
      const result = await undoDraw();
      setProblems(result.ok ? [] : [result.error]);
    });
  }

  const stops = problems.length > 0 ? problems : blockers;
  const blocked = peopleCount === 0 || waitingFor.length > 0 || blockers.length > 0;

  if (!drawn) {
    const waiting =
      peopleCount === 0
        ? "Añade a la familia para empezar"
        : waitingFor.length === peopleCount && peopleCount > 1
          ? "Esperando las cartas de todos"
          : waitingFor.length > 0
            ? `Esperando la carta de ${listNames(waitingFor)}`
            : "Arregla lo que está en rojo para poder repartir";
    return (
      <>
        {(stops.length > 0 || (!blocked && notes.length > 0)) && (
          <motion.article className="paper paper-gap" {...paperIn(0.3)}>
            <h2 className="paper-title">Antes de repartir</h2>
            {stops.map((text) => (
              <p key={text} className="pencil" data-tone="brick" role="alert">
                {text}
              </p>
            ))}
            {stops.length === 0 &&
              notes.map((text) => (
                <p key={text} className="pencil" data-tone="amber">
                  {text}
                </p>
              ))}
          </motion.article>
        )}
        <div style={{ marginTop: 34 }}>
          {pending ? (
            <div className="seal-zone" role="status">
              <span style={{ color: "var(--gold)", height: 108, display: "grid", placeItems: "center" }}>
                <Crowns busy />
              </span>
              <p className="seal-label">Los Reyes reparten</p>
            </div>
          ) : (
            <SealHold label="Mantén pulsado para repartir" waiting={waiting} disabled={blocked} onSealed={draw} />
          )}
        </div>
      </>
    );
  }

  return (
    <motion.article className="paper paper-gap" {...paperIn(0.3)}>
      <h2 className="paper-title">Reparto hecho</h2>

      {/* How fair the draw is: one number, and the two facts behind it. */}
      {fairness && (
        <div className="ledger-row" data-score={fairness.word}>
          <span className="written">
            <b>{fairness.word}</b>
          </span>
          <span className="written num">{fairness.score} de 100</span>
          <span className="pencil">
            {fairness.spendMin === fairness.spendMax
              ? `Cada persona gasta el ${fairness.spendMax} % de su presupuesto.`
              : `Cada persona gasta entre el ${fairness.spendMin} % y el ${fairness.spendMax} % de su presupuesto.`}{" "}
            {fairness.receiveMin === fairness.receiveMax
              ? `Cada una recibe ${count(fairness.receiveMax, "regalo", "regalos")}.`
              : `Cada una recibe entre ${fairness.receiveMin} y ${fairness.receiveMax} regalos.`}
          </span>
        </div>
      )}

      {/* What each person spends, next to their own budget. */}
      <h3 className="ledger-head">Lo que gasta cada persona</h3>
      <ul>
        {people
          .filter((person) => !person.isChild)
          .map((person) => {
            const part = person.budgetCents > 0 ? person.spendsCents / person.budgetCents : 0;
            return (
              <li key={person.id} className="ledger-row">
                <span className="written">{person.name}</span>
                <span className="written num">
                  {euros(person.spendsCents)} de {euros(person.budgetCents)}
                </span>
                <span className="ledger-bar ledger-share" data-over={part > 1} aria-hidden="true">
                  <i style={{ width: `${Math.min(100, part * 100)}%` }} />
                </span>
              </li>
            );
          })}
      </ul>

      <h3 className="ledger-head">Las compras</h3>
      <p className="pencil">
        {bought} de {count(total, "regalo comprado", "regalos comprados")}
      </p>
      <div className="ledger-bar" aria-hidden="true">
        <i style={{ width: `${total > 0 ? (bought / total) * 100 : 0}%` }} />
      </div>

      {showSecret && (
        <ul className="ledger-secret">
          {secret.map((row, i) => (
            <li key={i} className="ledger-row">
              <span className="written">{row.buyer}</span>
              <span className="written num">{euros(row.priceCents)}</span>
              <span className="pencil" data-tone={row.bought ? "pine" : undefined}>
                {row.title}, para {row.owner}
                {row.bought ? ". Comprado" : ""}
              </span>
            </li>
          ))}
        </ul>
      )}

      {problems.map((text) => (
        <p key={text} className="pencil" data-tone="brick" role="alert">
          {text}
        </p>
      ))}

      <div className="inline-links">
        <Link className="penlink" href={showSecret ? "/admin" : "/admin?reparto=1"} scroll={false}>
          {showSecret ? "Ocultar quién compra qué" : "Ver quién compra qué"}
        </Link>
        <button
          type="button"
          className="penlink"
          disabled={pending}
          onClick={() => (confirm === "again" ? draw() : setConfirm("again"))}
        >
          {pending && confirm === null
            ? "Repartiendo"
            : confirm === "again"
              ? bought > 0
                ? `Sí, repartir otra vez. Se pierden ${count(bought, "compra marcada", "compras marcadas")}`
                : "Sí, repartir otra vez"
              : "Repartir otra vez"}
        </button>
        <button
          type="button"
          className="penlink"
          data-tone="danger"
          disabled={pending}
          onClick={() => (confirm === "undo" ? undo() : setConfirm("undo"))}
        >
          {confirm === "undo" ? "Sí, deshacer y abrir las cartas" : "Deshacer reparto"}
        </button>
      </div>
    </motion.article>
  );
}
