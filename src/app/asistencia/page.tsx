import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { autorizarKiosco } from "@/lib/kiosco";
import { Kiosco } from "./kiosco";

export const metadata: Metadata = { title: "Control de Asistencia" };

export default function PaginaAsistencia() {
  return (
    <Suspense fallback={<p className="p-10 text-center text-tenue">Cargando terminal...</p>}>
      <Terminal />
    </Suspense>
  );
}

async function Terminal() {
  const acceso = await autorizarKiosco();

  if (!acceso) {
    return (
      <main className="grid min-h-screen place-items-center p-6">
        <div className="tarjeta max-w-md text-center">
          <h1 className="mb-2 text-xl font-bold">Equipo no habilitado</h1>
          <p className="mb-4 text-sm text-tenue">
            Este equipo no está habilitado como terminal de asistencia. Un administrador debe iniciar sesión y
            habilitarlo desde el panel.
          </p>
          <Link href="/login" className="btn">
            Iniciar sesión de administrador
          </Link>
        </div>
      </main>
    );
  }

  return <Kiosco />;
}
