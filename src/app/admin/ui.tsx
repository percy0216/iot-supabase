"use client";

import { useActionState, useEffect, useRef, useTransition, useState, type ReactNode } from "react";
import { cambiarEstado, eliminar, type Resultado } from "./acciones";

type Accion = (prev: Resultado, fd: FormData) => Promise<Resultado>;
type Tabla = Parameters<typeof eliminar>[0];

export function Alerta({ resultado }: { resultado: Resultado }) {
  if (!resultado) return null;
  return (
    <p
      role="status"
      className={`mb-3 rounded-lg border px-3 py-2 text-sm ${
        resultado.ok ? "border-green-800 bg-green-950 text-green-300" : "border-red-900 bg-red-950 text-red-300"
      }`}
    >
      {resultado.mensaje}
    </p>
  );
}

/** Formulario que ejecuta una Server Action y muestra el resultado; se limpia al guardar. */
export function FormularioAccion({
  accion,
  children,
  textoBoton = "Guardar",
  className = "",
}: {
  accion: Accion;
  children: ReactNode;
  textoBoton?: string;
  className?: string;
}) {
  const [resultado, enviar, pendiente] = useActionState(accion, null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (resultado?.ok) form.current?.reset();
  }, [resultado]);

  return (
    <form ref={form} action={enviar} className={className}>
      <Alerta resultado={resultado} />
      {children}
      <button type="submit" className="btn btn-verde" disabled={pendiente}>
        {pendiente ? "Guardando..." : textoBoton}
      </button>
    </form>
  );
}

export function BotonEstado({ tabla, id, estado }: { tabla: Tabla; id: number; estado: boolean }) {
  const [pendiente, iniciar] = useTransition();
  return (
    <button
      type="button"
      className={`rounded px-2 py-0.5 text-xs font-bold ${estado ? "bg-green-900 text-green-300" : "bg-slate-700 text-slate-300"}`}
      disabled={pendiente}
      title={estado ? "Clic para desactivar" : "Clic para activar"}
      onClick={() =>
        iniciar(async () => {
          const r = await cambiarEstado(tabla, id, !estado);
          if (r && !r.ok) alert(r.mensaje);
        })
      }
    >
      {pendiente ? "..." : estado ? "ACTIVO" : "INACTIVO"}
    </button>
  );
}

export function BotonEliminar({ tabla, id, confirmar }: { tabla: Tabla; id: number; confirmar: string }) {
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        className="btn btn-rojo px-2 py-1 text-xs"
        disabled={pendiente}
        onClick={() => {
          if (!confirm(confirmar)) return;
          iniciar(async () => {
            const r = await eliminar(tabla, id);
            setError(r && !r.ok ? r.mensaje : null);
          });
        }}
      >
        {pendiente ? "..." : "Eliminar"}
      </button>
      {error && <span className="max-w-56 text-xs text-red-300">{error}</span>}
    </span>
  );
}
