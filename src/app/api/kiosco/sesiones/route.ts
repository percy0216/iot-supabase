import { autorizarKiosco, noAutorizado } from "@/lib/kiosco";
import { crearClienteServicio } from "@/lib/supabase/admin";

/** Inicia la clase: crea la sesión, precarga la lista y encola el encendido del biométrico. */
export async function POST(request: Request) {
  if (!(await autorizarKiosco())) return noAutorizado();

  const body = await request.json().catch(() => ({}));
  const horarioId = Number(body?.horario_id);
  if (!Number.isInteger(horarioId) || horarioId <= 0) {
    return Response.json({ ok: false, mensaje: "horario_id inválido." }, { status: 422 });
  }

  const { data, error } = await crearClienteServicio().rpc("iniciar_sesion", { p_horario_id: horarioId });
  if (error) {
    console.error("iniciar_sesion", error);
    return Response.json({ ok: false, mensaje: "No se pudo iniciar la clase." }, { status: 500 });
  }

  const status = data.ok ? 200 : data.codigo === "ya_existe" ? 409 : 422;
  return Response.json(data, { status });
}
