import type { NextRequest } from "next/server";
import { autorizarKiosco, noAutorizado } from "@/lib/kiosco";
import { crearClienteServicio } from "@/lib/supabase/admin";
import { padronDeHorario } from "@/lib/datos";

/** Padrón del curso antes de iniciar la clase. */
export async function GET(request: NextRequest) {
  if (!(await autorizarKiosco())) return noAutorizado();

  const horarioId = Number(request.nextUrl.searchParams.get("horario_id"));
  if (!Number.isInteger(horarioId) || horarioId <= 0) {
    return Response.json({ ok: false, mensaje: "horario_id inválido." }, { status: 400 });
  }

  const lista = await padronDeHorario(crearClienteServicio(), horarioId);
  return Response.json({ ok: true, ...lista });
}
