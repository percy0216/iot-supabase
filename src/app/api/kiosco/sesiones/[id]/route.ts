import type { NextRequest } from "next/server";
import { autorizarKiosco, noAutorizado } from "@/lib/kiosco";
import { crearClienteServicio } from "@/lib/supabase/admin";
import { detalleSesion } from "@/lib/datos";

/** Estado de la sesión, lista de asistencia, último comando de hardware y estado del agente. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/kiosco/sesiones/[id]">) {
  if (!(await autorizarKiosco())) return noAutorizado();

  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) {
    return Response.json({ ok: false, mensaje: "Sesión inválida." }, { status: 400 });
  }

  const detalle = await detalleSesion(crearClienteServicio(), id);
  if (!detalle) return Response.json({ ok: false, mensaje: "Sesión no encontrada." }, { status: 404 });

  return Response.json({ ok: true, ...detalle });
}
