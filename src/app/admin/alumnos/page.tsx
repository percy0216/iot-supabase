import type { Metadata } from "next";
import { Suspense } from "react";
import { exigirAdmin } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { crearAlumno } from "../acciones";
import { Campo } from "../campo";
import { BotonEliminar, BotonEstado, FormularioAccion } from "../ui";

export const metadata: Metadata = { title: "Alumnos" };

export default function PaginaAlumnos() {
  return (
    <div className="grid gap-5">
      <h1 className="text-2xl font-bold text-blue-300">Alumnos</h1>
      <section className="tarjeta">
        <h2 className="mb-1 font-bold">Registrar alumno</h2>
        <p className="mb-3 text-sm text-tenue">
          El <b>ID biométrico</b> es el número de usuario con el que el alumno está registrado en el ZKTeco.
        </p>
        <FormularioAccion accion={crearAlumno} textoBoton="Registrar alumno">
          <div className="grid gap-3 sm:grid-cols-3">
            <Campo nombre="dni" etiqueta="DNI" patron="\d{8,20}" requerido />
            <Campo nombre="codigo" etiqueta="ID biométrico (ZKTeco)" />
            <Campo nombre="email" etiqueta="Correo" tipo="email" />
            <Campo nombre="nombres" etiqueta="Nombres" requerido />
            <Campo nombre="apellidos" etiqueta="Apellidos" requerido />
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
  const { data } = await db
    .from("alumnos")
    .select("id, dni, codigo, nombres, apellidos, email, estado, curso_alumno(cursos(codigo))")
    .order("apellidos")
    .order("nombres");

  return (
    <section className="tarjeta overflow-x-auto">
      <p className="mb-2 text-sm text-tenue">{data?.length ?? 0} alumnos</p>
      <table className="tabla">
        <thead>
          <tr>
            <th>ID bio.</th>
            <th>DNI</th>
            <th>Apellidos y nombres</th>
            <th>Cursos</th>
            <th>Estado</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((a) => (
            <tr key={a.id}>
              <td className="font-mono">{a.codigo ?? "-"}</td>
              <td className="font-mono">{a.dni}</td>
              <td>
                {a.apellidos}, {a.nombres}
              </td>
              <td className="text-xs text-tenue">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {(a.curso_alumno as any[]).map((ca) => ca.cursos?.codigo).join(", ") || "-"}
              </td>
              <td>
                <BotonEstado tabla="alumnos" id={a.id} estado={a.estado} />
              </td>
              <td className="text-right">
                <BotonEliminar tabla="alumnos" id={a.id} confirmar={`¿Eliminar a ${a.apellidos}, ${a.nombres}?`} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
