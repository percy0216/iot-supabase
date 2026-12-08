import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { exigirAdmin } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { crearCurso } from "../acciones";
import { Campo } from "../campo";
import { BotonEliminar, BotonEstado, FormularioAccion } from "../ui";

export const metadata: Metadata = { title: "Cursos" };

export default function PaginaCursos() {
  return (
    <div className="grid gap-5">
      <h1 className="text-2xl font-bold text-blue-300">Cursos</h1>
      <section className="tarjeta">
        <h2 className="mb-3 font-bold">Crear curso</h2>
        <FormularioAccion accion={crearCurso} textoBoton="Crear curso">
          <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
            <Campo nombre="codigo" etiqueta="Código" requerido />
            <Campo nombre="nombre" etiqueta="Nombre del curso" requerido />
          </div>
        </FormularioAccion>
      </section>
      <Suspense fallback={<p className="text-tenue">Cargando...</p>}>
        <Lista />
      </Suspense>
    </div>
  );
}

async function Lista() {
  await exigirAdmin();
  const db = await crearClienteServidor();
  const { data } = await db.from("cursos").select("id, codigo, nombre, estado, curso_alumno(count)").order("nombre");

  return (
    <section className="tarjeta overflow-x-auto">
      <table className="tabla">
        <thead>
          <tr>
            <th>Código</th>
            <th>Nombre</th>
            <th>Matriculados</th>
            <th>Estado</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((c) => (
            <tr key={c.id}>
              <td className="font-mono">{c.codigo}</td>
              <td>{c.nombre}</td>
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              <td>{(c.curso_alumno as any)?.[0]?.count ?? 0}</td>
              <td>
                <BotonEstado tabla="cursos" id={c.id} estado={c.estado} />
              </td>
              <td className="flex justify-end gap-2">
                <Link href={`/admin/cursos/${c.id}`} className="btn px-2 py-1 text-xs">
                  Matrícula
                </Link>
                <BotonEliminar tabla="cursos" id={c.id} confirmar={`¿Eliminar el curso ${c.codigo}?`} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
