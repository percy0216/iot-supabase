import type { NextRequest } from "next/server";
import { autorizarKiosco, noAutorizado } from "@/lib/kiosco";
import { crearClienteServicio } from "@/lib/supabase/admin";
import { buscarDocentePorDni } from "@/lib/datos";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/kiosco/docente/[dni]">) {
  if (!(await autorizarKiosco())) return noAutorizado();

  const { dni } = await ctx.params;
  if (!/^\d{8}$/.test(dni)) {
    return Response.json({ encontrado: false, mensaje: "El DNI debe tener 8 dígitos." }, { status: 400 });
  }

  const resultado = await buscarDocentePorDni(crearClienteServicio(), dni);
  if (!resultado) return Response.json({ encontrado: false, mensaje: "Docente no encontrado." });

  return Response.json({ encontrado: true, ...resultado });
}
