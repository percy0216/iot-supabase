import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { obtenerUsuario } from "@/lib/auth";
import { FormularioLogin } from "./formulario";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function PaginaLogin() {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="tarjeta w-full max-w-sm">
        <h1 className="mb-1 text-xl font-bold">Panel administrativo</h1>
        <p className="mb-5 text-sm text-tenue">AseGurala · Control de asistencia</p>
        <Suspense fallback={null}>
          <RedirigirSiHaySesion />
        </Suspense>
        <FormularioLogin />
      </div>
    </main>
  );
}

async function RedirigirSiHaySesion() {
  if (await obtenerUsuario()) redirect("/admin");
  return null;
}
