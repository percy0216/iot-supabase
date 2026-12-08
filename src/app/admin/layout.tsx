import Link from "next/link";
import { Suspense } from "react";
import { obtenerUsuario } from "@/lib/auth";
import { cerrarSesion } from "./acciones";

const MENU = [
  { href: "/admin", texto: "Dashboard" },
  { href: "/admin/docentes", texto: "Docentes" },
  { href: "/admin/cursos", texto: "Cursos y matrícula" },
  { href: "/admin/alumnos", texto: "Alumnos" },
  { href: "/admin/horarios", texto: "Horarios" },
  { href: "/admin/marcaciones", texto: "Marcaciones" },
] as const;

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="mx-auto max-w-6xl p-5">
      <nav className="tarjeta mb-5 flex flex-wrap items-center justify-between gap-3 py-3">
        <div className="flex flex-wrap gap-2">
          {MENU.map((m) => (
            <Link key={m.href} href={m.href} className="btn btn-secundario">
              {m.texto}
            </Link>
          ))}
          <Link href="/asistencia" className="btn">
            Terminal de asistencia
          </Link>
        </div>
        <Suspense fallback={null}>
          <Usuario />
        </Suspense>
      </nav>
      {children}
    </div>
  );
}

async function Usuario() {
  const usuario = await obtenerUsuario();
  if (!usuario) return null;
  return (
    <form action={cerrarSesion} className="flex items-center gap-3 text-sm text-tenue">
      <span>{usuario.email}</span>
      <button type="submit" className="btn btn-rojo">
        Cerrar sesión
      </button>
    </form>
  );
}
