import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { exigirAdmin } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { matricularAlumno } from "../../acciones";
import { BotonEliminar, BotonEstado, FormularioAccion } from "../../ui";

export const metadata: Metadata = { title: "Matrícula" };

export default function PaginaMatricula({ params }: PageProps<"/admin/cursos/[id]">) {
  return (
    <Suspense fallback={<p className="text-tenue">Cargando...</p>}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: PageProps<"/admin/cursos/[id]">["params"] }) {
  await exigirAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const db = await crearClienteServidor();
  const { data: curso } = await db.from("cursos").select("id, codigo, nombre").eq("id", id).maybeSingle();
  if (!curso) notFound();

  const { data: matriculas } = await db
    .from("curso_alumno")
    .select("id, seccion, estado, alumnos!inner(dni, codigo, nombres, apellidos)")
    .eq("curso_id", id);

  const filas = (matriculas ?? [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((m) => ({ ...m, alumno: m.alumnos as any }))
    .sort((a, b) => a.alumno.apellidos.localeCompare(b.alumno.apellidos, "es"));

  return (
    <div className="grid gap-5">
      <div>
        <Link href="/admin/cursos" className="text-sm text-blue-300 hover:underline">
          ← Cursos
        </Link>
        <h1 className="text-2xl font-bold text-blue-300">
          {curso.codigo} · {curso.nombre}
        </h1>
      </div>

      <section className="tarjeta">
        <h2 className="mb-3 font-bold">Matricular alumno</h2>
        <FormularioAccion accion={matricularAlumno} textoBoton="Matricular">
          <input type="hidden" name="curso_id" value={curso.id} />
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <div className="mb-3">
              <label htmlFor="identificador" className="etiqueta">
                DNI o ID biométrico del alumno
              </label>
              <input id="identificador" name="identificador" required className="campo" />
            </div>
            <div className="mb-3">
              <label htmlFor="seccion" className="etiqueta">
                Sección (vacío = todas)
              </label>
              <input id="seccion" name="seccion" className="campo" maxLength={20} />
            </div>
          </div>
        </FormularioAccion>
      </section>

      <section className="tarjeta overflow-x-auto">
        <p className="mb-2 text-sm text-tenue">{filas.length} matriculados</p>
        <table className="tabla">
          <thead>
            <tr>
              <th>ID bio.</th>
              <th>DNI</th>
              <th>Apellidos y nombres</th>
              <th>Sección</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filas.map((m) => (
              <tr key={m.id}>
                <td className="font-mono">{m.alumno.codigo ?? "-"}</td>
                <td className="font-mono">{m.alumno.dni}</td>
                <td>
                  {m.alumno.apellidos}, {m.alumno.nombres}
                </td>
                <td>{m.seccion ?? "Todas"}</td>
                <td>
                  <BotonEstado tabla="curso_alumno" id={m.id} estado={m.estado} />
                </td>
                <td className="text-right">
                  <BotonEliminar tabla="curso_alumno" id={m.id} confirmar="¿Quitar al alumno de este curso?" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
