import Link from "next/link";
import { Scene, Stage, TopBar } from "@/components/Scene";

export default function Home() {
  return (
    <>
      <Scene progress={0.02} />
      <Stage>
        <TopBar />
        <section className="hero">
          <h1 className="display">La noche de Reyes empieza con una carta</h1>
          <p className="night-note">Abre el enlace que te han enviado para escribir la tuya.</p>
          <Link className="penlink" href="/admin">
            Organizo yo
          </Link>
        </section>
      </Stage>
    </>
  );
}
