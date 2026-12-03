import type { Metadata } from "next";
import { adminLogout } from "@/app/actions";
import { DrawPaper, Family, RulesPaper } from "@/components/admin/Ledger";
import { Login } from "@/components/admin/Login";
import { Countdown, Scene, Stage, TopBar } from "@/components/Scene";
import { isAdmin } from "@/lib/auth";
import { daysUntil } from "@/lib/rules";
import { loadAdmin } from "@/lib/view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cartero real" };

type Props = { searchParams: Promise<{ reparto?: string }> };

export default async function AdminPage({ searchParams }: Props) {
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
  const data = await loadAdmin(showSecret);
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
      <Scene progress={progress} dim arrived={data.drawn && total > 0 && bought === total} />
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
