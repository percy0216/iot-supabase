import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { exigirAdmin } from "@/lib/auth";
import { estadoDispositivo } from "@/lib/datos";
import { COOKIE_KIOSCO, tokenKioscoValido } from "@/lib/kiosco";
import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHoraLima } from "@/lib/tiempo";
import { deshabilitarKiosco, habilitarKiosco } from "./acciones";

export const metadata: Metadata = { title: "Dashboard" };

export default function Dashboard() {
  return (
    <Suspense fallback={<p className="text-tenue">Cargando...</p>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await exigirAdmin();
  const db = await crearClienteServidor();

  const [docentes, cursos, sesiones, dispositivo, noReconocidas, kioscoHabilitado] = await Promise.all([
    db.from("docentes").select("id", { count: "exact", head: true }),
    db.from("cursos").select("id, codigo, nombre, curso_alumno(count)").order("nombre"),
    db
      .from("sesiones_clase")
      .select(
        "id, fecha, estado, hora_inicio_real, hora_fin_real, horarios(seccion, docente_curso(cursos(codigo, nombre), docentes(nombres, apellidos)))",
      )
      .order("id", { ascending: false })
      .limit(25),
    estadoDispositivo(db),
    db.from("marcaciones").select("id", { count: "exact", head: true }).neq("resultado", "registrada"),
    cookies().then((c) => tokenKioscoValido(c.get(COOKIE_KIOSCO)?.value)),
  ]);

  return (
    <div className="grid gap-5">
      <h1 className="text-2xl font-bold text-blue-300">Dashboard administrativo</h1>

      <div className="grid gap-4 sm:grid-cols-4">
        <Kpi titulo="Docentes" valor={docentes.count ?? 0} />
        <Kpi titulo="Cursos" valor={cursos.data?.length ?? 0} />
        <Kpi titulo="Sesiones recientes" valor={sesiones.data?.length ?? 0} />
        <Link href="/admin/marcaciones">
          <Kpi titulo="Marcaciones no asignadas" valor={noReconocidas.count ?? 0} />
        </Link>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="tarjeta">
          <h2 className="mb-3 font-bold">Hardware del laboratorio</h2>
          <ul className="grid gap-1 text-sm">
            <li>{dispositivo.agente_en_linea ? "🟢" : "⚪"} Agente local</li>
            <li>{dispositivo.arduino_ok ? "🟢" : "⚪"} Arduino (relé)</li>
            <li>{dispositivo.biometrico_ok ? "🟢" : "⚪"} ZKTeco MB10-VL</li>
          </ul>
          <p className="mt-2 text-sm text-tenue">{dispositivo.mensaje}</p>
        </section>

        <section className="tarjeta">
          <h2 className="mb-3 font-bold">Este equipo como terminal</h2>
          <p className="mb-3 text-sm text-tenue">
            {kioscoHabilitado
              ? "Este navegador está habilitado como terminal de asistencia (sin necesidad de iniciar sesión)."
              : "Habilite este navegador para usarlo como terminal de asistencia en el laboratorio sin dejar la sesión de administrador abierta."}
          </p>
          <form action={kioscoHabilitado ? deshabilitarKiosco : habilitarKiosco}>
            <button type="submit" className={`btn ${kioscoHabilitado ? "btn-rojo" : "btn-verde"}`}>
              {kioscoHabilitado ? "Deshabilitar terminal" : "Habilitar como terminal"}
            </button>
          </form>
        </section>
      </div>

      <section className="tarjeta">
        <h2 className="mb-3 font-bold">Cursos</h2>
        <table className="tabla">
          <thead>
            <tr>
              <th>Código</th>
              <th>Nombre</th>
              <th>Alumnos</th>
            </tr>
          </thead>
          <tbody>
            {(cursos.data ?? []).map((c) => (
              <tr key={c.id}>
                <td className="font-mono">{c.codigo}</td>
                <td>
                  <Link className="text-blue-300 hover:underline" href={`/admin/cursos/${c.id}`}>
                    {c.nombre}
                  </Link>
                </td>
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                <td>{(c.curso_alumno as any)?.[0]?.count ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="tarjeta overflow-x-auto">
        <h2 className="mb-3 font-bold">Últimas sesiones de clase</h2>
        <table className="tabla">
          <thead>
            <tr>
              <th>#</th>
              <th>Fecha</th>
              <th>Curso</th>
              <th>Docente</th>
              <th>Inicio</th>
              <th>Fin</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {(sesiones.data ?? []).map((s) => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const h = s.horarios as any;
              return (
                <tr key={s.id}>
                  <td>{s.id}</td>
                  <td>{s.fecha}</td>
                  <td>
                    {h?.docente_curso?.cursos?.codigo} · Secc. {h?.seccion}
                  </td>
                  <td>
                    {h?.docente_curso?.docentes?.apellidos}, {h?.docente_curso?.docentes?.nombres}
                  </td>
                  <td>{fechaHoraLima(s.hora_inicio_real)}</td>
                  <td>{fechaHoraLima(s.hora_fin_real)}</td>
                  <td>
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-bold ${s.estado === "iniciada" ? "bg-blue-900 text-blue-200" : "bg-slate-700"}`}
                    >
                      {s.estado.toUpperCase()}
                    </span>
                  </td>
                  <td className="whitespace-nowrap">
                    <a
                      className="text-blue-300 hover:underline"
                      href={`/api/reportes/asistencia?sesion_id=${s.id}`}
                      target="_blank"
                      rel="noopener"
                    >
                      PDF
                    </a>
                    {" · "}
                    <a
                      className="text-blue-300 hover:underline"
                      href={`/api/reportes/asistencia?sesion_id=${s.id}&formato=xlsx`}
                    >
                      Excel
                    </a>
                  </td>
                </tr>
              );
            })}
            {!sesiones.data?.length && (
              <tr>
                <td colSpan={8} className="text-center text-tenue">
                  Aún no hay sesiones registradas.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function Kpi({ titulo, valor }: { titulo: string; valor: number }) {
  return (
    <div className="tarjeta">
      <div className="text-xs uppercase text-tenue">{titulo}</div>
      <div className="text-3xl font-bold text-blue-300">{valor}</div>
    </div>
  );
}
