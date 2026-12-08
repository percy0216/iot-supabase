import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { listaDeSesion, padronDeHorario } from "@/lib/datos";
import { ahoraLima, fechaHoraLima, horaLima } from "@/lib/tiempo";

export interface FilaReporte {
  fecha: string;
  codigo: string | null;
  dni: string;
  apellidos: string;
  nombres: string;
  estado: "ASISTIÓ" | "FALTA" | "PENDIENTE";
  hora: string;
}

export interface DatosReporte {
  curso: string;
  codigoCurso: string;
  docente: string;
  seccionHorario: string;
  generado: string;
  filas: FilaReporte[];
  resumen: { total: number; asistieron: number; faltaron: number };
}

type Resultado = { ok: true; datos: DatosReporte } | { ok: false; status: number; mensaje: string };

/**
 * Datos del reporte de asistencia.
 * sesionId  -> una sesión
 * horarioId -> todas las sesiones de ese horario (o el padrón si aún no hay sesiones)
 */
export async function obtenerReporte(
  db: SupabaseClient,
  sesionId: number | null,
  horarioId: number | null,
): Promise<Resultado> {
  if (sesionId) {
    const { data } = await db.from("sesiones_clase").select("horario_id").eq("id", sesionId).maybeSingle();
    if (!data) return { ok: false, status: 404, mensaje: "Sesión no encontrada." };
    horarioId = data.horario_id;
  }
  if (!horarioId) return { ok: false, status: 400, mensaje: "Indique sesion_id u horario_id." };

  const { data: info } = await db
    .from("horarios")
    .select("seccion, hora_inicio, hora_fin, docente_curso!inner(cursos(codigo, nombre), docentes(dni, nombres, apellidos))")
    .eq("id", horarioId)
    .maybeSingle();
  if (!info) return { ok: false, status: 404, mensaje: "Horario no encontrado." };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dc = info.docente_curso as any;

  const { data: sesiones } = sesionId
    ? await db.from("sesiones_clase").select("id, fecha").eq("id", sesionId)
    : await db.from("sesiones_clase").select("id, fecha").eq("horario_id", horarioId).order("fecha", { ascending: false });

  const filas: FilaReporte[] = [];
  if (sesiones?.length) {
    for (const s of sesiones) {
      for (const a of (await listaDeSesion(db, s.id)).alumnos) {
        filas.push({
          fecha: s.fecha,
          codigo: a.codigo,
          dni: a.dni,
          apellidos: a.apellidos,
          nombres: a.nombres,
          estado: a.estado === "asistio" ? "ASISTIÓ" : "FALTA",
          hora: horaLima(a.hora_marcacion),
        });
      }
    }
  } else {
    const hoy = ahoraLima().fecha;
    for (const a of (await padronDeHorario(db, horarioId)).alumnos) {
      filas.push({ fecha: hoy, codigo: a.codigo, dni: a.dni, apellidos: a.apellidos, nombres: a.nombres, estado: "PENDIENTE", hora: "-" });
    }
  }

  const asistieron = filas.filter((f) => f.estado === "ASISTIÓ").length;
  return {
    ok: true,
    datos: {
      curso: `${dc?.cursos?.codigo ?? ""} - ${dc?.cursos?.nombre ?? ""}`,
      codigoCurso: dc?.cursos?.codigo ?? "CURSO",
      docente: `${dc?.docentes?.apellidos ?? ""}, ${dc?.docentes?.nombres ?? ""} (DNI ${dc?.docentes?.dni ?? ""})`,
      seccionHorario: `${info.seccion} · ${info.hora_inicio.slice(0, 5)} - ${info.hora_fin.slice(0, 5)}`,
      generado: fechaHoraLima(new Date().toISOString()),
      filas,
      resumen: { total: filas.length, asistieron, faltaron: filas.length - asistieron },
    },
  };
}
