import { Scene, Stage, TopBar } from "@/components/Scene";

export default function NotFound() {
  return (
    <>
      <Scene progress={0.02} />
      <Stage>
        <TopBar />
        <section className="hero">
          <h1 className="display">Este enlace no lleva a ninguna carta</h1>
          <p className="night-note">Pide tu enlace de nuevo a quien organiza.</p>
        </section>
      </Stage>
    </>
  );
}
