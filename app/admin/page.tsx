import type { Metadata } from "next";
import { adminLogout } from "@/app/actions";
import { DrawPaper, Family, RulesPaper } from "@/components/admin/Ledger";
import { Login } from "@/components/admin/Login";
import { Countdown, Scene, Stage, TopBar } from "@/components/Scene";
import { hasPassword, isAdmin } from "@/lib/auth";
import { databaseUrl } from "@/lib/db";
import { daysUntil } from "@/lib/rules";
import { loadAdmin } from "@/lib/view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cartero real" };

type Props = { searchParams: Promise<{ reparto?: string }> };

/** Shown when the site cannot work yet. It says what to do, in order. */
function Setup({ title, steps }: { title: string; steps: string[] }) {
  return (
    <>
      <Scene progress={0.02} />
      <Stage>
        <TopBar />
        <section className="hero">
          <h1 className="display">{title}</h1>
          {steps.map((step, index) => (
            <p key={step} className="night-note">
              {steps.length > 1 ? `${index + 1}. ` : ""}
              {step}
            </p>
          ))}
        </section>
      </Stage>
    </>
  );
}

/** A database error in a few words, without addresses or keys. */
function describe(error: unknown): string {
  const { code, message } = error as { code?: string; message?: string };
  const text = String(message ?? error)
    .replace(/postgres(ql)?:\/\/\S+/gi, "[dirección]")
    .replace(/[\w.-]+\.neon\.\w+\S*/gi, "[servidor]")
    .slice(0, 220);
  return `${code ? `Código ${code}. ` : ""}${text}`;
}

export default async function AdminPage({ searchParams }: Props) {
  // A new site needs two things from Vercel. This page says which one is missing.
  const todo: string[] = [];
  if (!hasPassword()) todo.push("Añade la contraseña. En Vercel: Settings, Environment Variables, ADMIN_PASSWORD.");
  if (!databaseUrl() && process.env.VERCEL) {
    todo.push("Conecta la base de datos. En Vercel: Storage, Create Database, Neon, y conéctala a este proyecto.");
  }
  if (todo.length > 0) {
    todo.push("Vuelve a desplegar. En Vercel: Deployments, menú del último despliegue, Redeploy.");
    return <Setup title={todo.length > 2 ? "Faltan dos pasos" : "Falta un paso"} steps={todo} />;
  }

  if (!(await isAdmin())) {
    return (
      <>
        <Scene progress={0.02} />
        <Stage>
          <TopBar />
          <section className="hero">
            <h1 className="display">Cartero real</h1>
            <Login />
          </section>
        </Stage>
      </>
    );
  }

  const showSecret = (await searchParams).reparto === "1";
  let data: Awaited<ReturnType<typeof loadAdmin>>;
  try {
    data = await loadAdmin(showSecret);
  } catch (error) {
    // Only the organizer sees this, after the password.
    console.error(error);
    return <Setup title="La base de datos ha fallado" steps={[describe(error)]} />;
  }
  const { people, rules } = data;
  const total = people.reduce((sum, p) => sum + p.toBuy, 0);
  const bought = people.reduce((sum, p) => sum + p.bought, 0);
  const sent = people.filter((p) => p.letter === "sent").length;

  // The caravan shows how far the whole family is.
  const progress = data.drawn
    ? 0.5 + (0.5 * bought) / Math.max(1, total)
    : 0.04 + (0.42 * sent) / Math.max(1, people.length);

  return (
    <>
      <Scene progress={progress} dim />
      <Stage>
        <TopBar />
        <div className="greeting">
          <h1 className="display">Cartero real</h1>
          <Countdown days={daysUntil(rules.reyes, rules.today)} />
        </div>
        <Family people={people} drawn={data.drawn} />
        <RulesPaper
          key={`${rules.reyes}-${rules.maxPriceCents}-${data.manualMax}`}
          reyes={rules.reyes}
          maxPriceCents={rules.maxPriceCents}
          autoMaxCents={rules.autoMaxCents}
          manual={data.manualMax}
          drawn={data.drawn}
        />
        <DrawPaper
          drawn={data.drawn}
          waitingFor={data.waitingFor}
          blockers={data.blockers}
          notes={data.notes}
          secret={data.secret}
          showSecret={showSecret}
          people={people}
          fairness={data.fairness}
          bought={bought}
          total={total}
          peopleCount={people.length}
        />
        <form action={adminLogout} style={{ marginTop: 30, paddingLeft: 6 }}>
          <button type="submit" className="penlink">
            Salir
          </button>
        </form>
      </Stage>
    </>
  );
}
