import type { Metadata } from "next";
import { Suspense } from "react";
import { exigirAdmin } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { crearDocente } from "../acciones";
import { BotonEliminar, BotonEstado, FormularioAccion } from "../ui";
import { Campo } from "../campo";

export const metadata: Metadata = { title: "Docentes" };

export default function PaginaDocentes() {
  return (
    <div className="grid gap-5">
      <h1 className="text-2xl font-bold text-blue-300">Docentes</h1>
      <section className="tarjeta">
        <h2 className="mb-3 font-bold">Registrar docente</h2>
        <FormularioAccion accion={crearDocente} textoBoton="Registrar docente">
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo nombre="dni" etiqueta="DNI (8 dígitos)" patron="\d{8}" requerido />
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
  const { data } = await db.from("docentes").select("id, dni, nombres, apellidos, email, estado").order("apellidos");

  return (
    <section className="tarjeta overflow-x-auto">
      <table className="tabla">
        <thead>
          <tr>
            <th>DNI</th>
            <th>Apellidos y nombres</th>
            <th>Correo</th>
            <th>Estado</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((d) => (
            <tr key={d.id}>
              <td className="font-mono">{d.dni}</td>
              <td>
                {d.apellidos}, {d.nombres}
              </td>
              <td>{d.email ?? "-"}</td>
              <td>
                <BotonEstado tabla="docentes" id={d.id} estado={d.estado} />
              </td>
              <td className="text-right">
                <BotonEliminar tabla="docentes" id={d.id} confirmar={`¿Eliminar al docente ${d.apellidos}?`} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
