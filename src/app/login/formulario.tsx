"use client";

import { useActionState } from "react";
import { iniciarSesion } from "@/app/admin/acciones";
import { Alerta } from "@/app/admin/ui";

export function FormularioLogin() {
  const [resultado, enviar, pendiente] = useActionState(iniciarSesion, null);
  return (
    <form action={enviar}>
      <Alerta resultado={resultado} />
      <label htmlFor="email" className="etiqueta">
        Correo
      </label>
      <input id="email" name="email" type="email" required autoComplete="username" className="campo mb-3" />
      <label htmlFor="password" className="etiqueta">
        Contraseña
      </label>
      <input
        id="password"
        name="password"
        type="password"
        required
        autoComplete="current-password"
        className="campo mb-4"
      />
      <button type="submit" className="btn w-full" disabled={pendiente}>
        {pendiente ? "Ingresando..." : "Ingresar"}
      </button>
    </form>
  );
}
