import type { NextRequest } from "next/server";
import { autorizarKiosco, noAutorizado } from "@/lib/kiosco";
import { crearClienteServicio } from "@/lib/supabase/admin";

/** Finaliza la clase y encola el apagado del biométrico (el agente sincroniza antes de apagar). */
export async function POST(_req: NextRequest, ctx: RouteContext<"/api/kiosco/sesiones/[id]/finalizar">) {
  if (!(await autorizarKiosco())) return noAutorizado();

  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) {
    return Response.json({ ok: false, mensaje: "Sesión inválida." }, { status: 400 });
  }

  const { data, error } = await crearClienteServicio().rpc("finalizar_sesion", { p_sesion_id: id });
  if (error) {
    console.error("finalizar_sesion", error);
    return Response.json({ ok: false, mensaje: "No se pudo finalizar la clase." }, { status: 500 });
  }

  return Response.json(data, { status: data.ok ? 200 : 409 });
}
