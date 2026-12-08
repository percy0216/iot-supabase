import type { Metadata } from "next";
import { Suspense } from "react";
import { exigirAdmin } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHoraLima } from "@/lib/tiempo";

export const metadata: Metadata = { title: "Marcaciones" };

const RESULTADOS: Record<string, { texto: string; clase: string }> = {
  registrada: { texto: "Registrada", clase: "bg-green-900 text-green-300" },
  alumno_no_encontrado: { texto: "ID no registrado", clase: "bg-red-950 text-red-300" },
  sin_sesion: { texto: "Sin clase en curso", clase: "bg-amber-950 text-amber-300" },
  pendiente: { texto: "Pendiente", clase: "bg-slate-700" },
};

export default function PaginaMarcaciones() {
  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl font-bold text-blue-300">Marcaciones del biométrico</h1>
        <p className="text-sm text-tenue">
          Registro crudo de lo que envía el ZKTeco. Las marcaciones con &quot;ID no registrado&quot; indican usuarios del
          biométrico que no tienen su ID biométrico cargado en Alumnos.
        </p>
      </div>
      <Suspense fallback={<p className="text-tenue">Cargando...</p>}>
        <Lista />
      </Suspense>
    </div>
  );
}

async function Lista() {
  await exigirAdmin();
  const db = await crearClienteServidor();
  const { data } = await db
    .from("marcaciones")
    .select("id, dispositivo_id, user_id, nombre_biometrico, marcado_en, resultado, sesion_clase_id, alumnos(nombres, apellidos)")
    .order("marcado_en", { ascending: false })
    .limit(200);

  return (
    <section className="tarjeta overflow-x-auto">
      <table className="tabla">
        <thead>
          <tr>
            <th>Fecha y hora</th>
            <th>ID bio.</th>
            <th>Nombre en biométrico</th>
            <th>Alumno</th>
            <th>Sesión</th>
            <th>Resultado</th>
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((m) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const a = m.alumnos as any;
            const r = RESULTADOS[m.resultado] ?? RESULTADOS.pendiente;
            return (
              <tr key={m.id}>
                <td>{fechaHoraLima(m.marcado_en)}</td>
                <td className="font-mono">{m.user_id}</td>
                <td>{m.nombre_biometrico ?? "-"}</td>
                <td>{a ? `${a.apellidos}, ${a.nombres}` : "-"}</td>
                <td>{m.sesion_clase_id ?? "-"}</td>
                <td>
                  <span className={`rounded px-2 py-0.5 text-xs font-bold ${r.clase}`}>{r.texto}</span>
                </td>
              </tr>
            );
          })}
          {!data?.length && (
            <tr>
              <td colSpan={6} className="text-center text-tenue">
                Sin marcaciones todavía.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}
