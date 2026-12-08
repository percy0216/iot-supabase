import type { Metadata } from "next";
import { Suspense } from "react";
import { exigirAdmin } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { DIAS } from "@/lib/tiempo";
import { crearHorario } from "../acciones";
import { BotonEliminar, BotonEstado, FormularioAccion } from "../ui";

export const metadata: Metadata = { title: "Horarios" };

export default function PaginaHorarios() {
  return (
    <Suspense fallback={<p className="text-tenue">Cargando...</p>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await exigirAdmin();
  const db = await crearClienteServidor();
  const [docentes, cursos, horarios] = await Promise.all([
    db.from("docentes").select("id, nombres, apellidos").eq("estado", true).order("apellidos"),
    db.from("cursos").select("id, codigo, nombre").eq("estado", true).order("nombre"),
    db
      .from("horarios")
      .select("id, seccion, dia_semana, hora_inicio, hora_fin, estado, docente_curso!inner(cursos(codigo, nombre), docentes(nombres, apellidos))")
      .order("dia_semana")
      .order("hora_inicio"),
  ]);

  return (
    <div className="grid gap-5">
      <h1 className="text-2xl font-bold text-blue-300">Asignación de cursos y horarios</h1>

      <section className="tarjeta">
        <h2 className="mb-3 font-bold">Nuevo horario</h2>
        <FormularioAccion accion={crearHorario} textoBoton="Guardar horario">
          <div className="grid gap-3 sm:grid-cols-3">
            <Selector nombre="docente_id" etiqueta="Docente">
              {(docentes.data ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.apellidos}, {d.nombres}
                </option>
              ))}
            </Selector>
            <Selector nombre="curso_id" etiqueta="Curso">
              {(cursos.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.codigo} - {c.nombre}
                </option>
              ))}
            </Selector>
            <div className="mb-3">
              <label htmlFor="seccion" className="etiqueta">
                Sección
              </label>
              <input id="seccion" name="seccion" defaultValue="A" required maxLength={20} className="campo" />
            </div>
            <Selector nombre="dia_semana" etiqueta="Día">
              {Object.entries(DIAS).map(([n, nombre]) => (
                <option key={n} value={n}>
                  {nombre}
                </option>
              ))}
            </Selector>
            <div className="mb-3">
              <label htmlFor="hora_inicio" className="etiqueta">
                Hora inicio
              </label>
              <input id="hora_inicio" name="hora_inicio" type="time" required className="campo" />
            </div>
            <div className="mb-3">
              <label htmlFor="hora_fin" className="etiqueta">
                Hora fin
              </label>
              <input id="hora_fin" name="hora_fin" type="time" required className="campo" />
            </div>
          </div>
        </FormularioAccion>
      </section>

      <section className="tarjeta overflow-x-auto">
        <table className="tabla">
          <thead>
            <tr>
              <th>Día</th>
              <th>Horario</th>
              <th>Curso</th>
              <th>Sección</th>
              <th>Docente</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {(horarios.data ?? []).map((h) => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const dc = h.docente_curso as any;
              return (
                <tr key={h.id}>
                  <td>{DIAS[h.dia_semana]}</td>
                  <td className="font-mono">
                    {h.hora_inicio.slice(0, 5)} - {h.hora_fin.slice(0, 5)}
                  </td>
                  <td>
                    {dc?.cursos?.codigo} - {dc?.cursos?.nombre}
                  </td>
                  <td>{h.seccion}</td>
                  <td>
                    {dc?.docentes?.apellidos}, {dc?.docentes?.nombres}
                  </td>
                  <td>
                    <BotonEstado tabla="horarios" id={h.id} estado={h.estado} />
                  </td>
                  <td className="text-right">
                    <BotonEliminar tabla="horarios" id={h.id} confirmar="¿Eliminar este horario?" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function Selector({ nombre, etiqueta, children }: { nombre: string; etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <label htmlFor={nombre} className="etiqueta">
        {etiqueta}
      </label>
      <select id={nombre} name={nombre} required className="campo" defaultValue="">
        <option value="" disabled>
          -- Seleccione --
        </option>
        {children}
      </select>
    </div>
  );
}
