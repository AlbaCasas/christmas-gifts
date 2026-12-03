"use client";

import { useActionState } from "react";
import { adminLogin, type Result } from "@/app/actions";
import { SealSmall } from "../Controls";
import { ArrowRight } from "../icons";

export function Login() {
  const [state, action, pending] = useActionState<Result | null, FormData>(adminLogin, null);
  return (
    <form action={action} style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 18 }}>
      <label className="visually-hidden" htmlFor="password">
        Contraseña
      </label>
      <input
        id="password"
        name="password"
        type="password"
        className="chalk-input"
        placeholder="Contraseña"
        autoComplete="current-password"
        required
      />
      <SealSmall type="submit" onNight disabled={pending} icon={<ArrowRight size={24} />}>
        Entrar
      </SealSmall>
      <p className="night-note" role="alert" style={{ minHeight: 24 }}>
        {state && !state.ok ? state.error : ""}
      </p>
    </form>
  );
}
