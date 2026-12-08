import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ahoraLima, aMinutos, horaLima } from "@/lib/tiempo";
import type { AlumnoAsistencia, EstadoDispositivo, HorarioDocente, ListaAsistencia } from "@/lib/tipos";

type Db = SupabaseClient;

const AGENTE_TIMEOUT_MS = 20_000;

/** Docente activo por DNI con sus horarios (prioriza los de hoy, como el sistema original). */
export async function buscarDocentePorDni(db: Db, dni: string) {
  const { data: docente, error } = await db
    .from("docentes")
    .select("id, dni, nombres, apellidos")
    .eq("dni", dni)
    .eq("estado", true)
    .maybeSingle();
  if (error) throw error;
  if (!docente) return null;

  const { data: filas, error: e2 } = await db
    .from("horarios")
    .select(
      "id, seccion, dia_semana, hora_inicio, hora_fin, docente_curso!inner(docente_id, estado, cursos!inner(id, codigo, nombre, estado))",
    )
    .eq("estado", true)
    .eq("docente_curso.docente_id", docente.id)
    .eq("docente_curso.estado", true)
    .eq("docente_curso.cursos.estado", true)
    .order("hora_inicio");
  if (e2) throw e2;

  const ahora = ahoraLima();
  const ids = (filas ?? []).map((h) => h.id);
  const { data: sesiones, error: e3 } = ids.length
    ? await db.from("sesiones_clase").select("id, horario_id, estado").eq("fecha", ahora.fecha).in("horario_id", ids)
    : { data: [], error: null };
  if (e3) throw e3;

  const minutosAhora = aMinutos(ahora.hora);

  const horarios: HorarioDocente[] = (filas ?? []).map((h) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const curso = (h.docente_curso as any).cursos as { id: number; codigo: string; nombre: string };
    const sesion = sesiones?.find((s) => s.horario_id === h.id);
    const esHoy = h.dia_semana === ahora.diaSemana;
    return {
      id: h.id,
      curso_id: curso.id,
      codigo: curso.codigo,
      nombre: curso.nombre,
      seccion: h.seccion,
      dia_semana: h.dia_semana,
      hora_inicio: h.hora_inicio,
      hora_fin: h.hora_fin,
      es_hoy: esHoy,
      sesion_id: sesion?.id ?? null,
      sesion_estado: (sesion?.estado as HorarioDocente["sesion_estado"]) ?? null,
      puede_iniciar:
        !sesion &&
        esHoy &&
        minutosAhora >= aMinutos(h.hora_inicio) - 10 &&
        minutosAhora < aMinutos(h.hora_fin),
    };
  });

  horarios.sort((a, b) => Number(b.es_hoy) - Number(a.es_hoy));
  const deHoy = horarios.filter((h) => h.es_hoy);
  const vistos = new Set<string>();
  const paraSelector = deHoy.length
    ? deHoy
    : horarios.filter((h) => {
        const k = `${h.curso_id}-${h.seccion}`;
        if (vistos.has(k)) return false;
        vistos.add(k);
        return true;
      });

  return { docente, horarios: paraSelector };
}

/** Padrón del curso de un horario, antes de iniciar la sesión (todos "falta"). */
export async function padronDeHorario(db: Db, horarioId: number): Promise<ListaAsistencia> {
  const { data: h, error } = await db
    .from("horarios")
    .select("seccion, docente_curso!inner(curso_id)")
    .eq("id", horarioId)
    .maybeSingle();
  if (error) throw error;
  if (!h) return { resumen: { total: 0, asistieron: 0, faltaron: 0 }, alumnos: [] };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cursoId = (h.docente_curso as any).curso_id as number;
  const { data, error: e2 } = await db
    .from("curso_alumno")
    .select("seccion, alumnos!inner(id, dni, codigo, nombres, apellidos, estado)")
    .eq("curso_id", cursoId)
    .eq("estado", true)
    .eq("alumnos.estado", true);
  if (e2) throw e2;

  const alumnos: AlumnoAsistencia[] = (data ?? [])
    .filter((ca) => ca.seccion === null || ca.seccion === h.seccion)
    .map((ca) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const a = ca.alumnos as any;
      return {
        id: a.id,
        dni: a.dni,
        codigo: a.codigo,
        nombres: a.nombres,
        apellidos: a.apellidos,
        estado: "falta" as const,
        hora_marcacion: null,
        hora_formateada: "-",
      };
    });

  return armarLista(alumnos);
}

/** Lista de asistencia de una sesión ya iniciada. */
export async function listaDeSesion(db: Db, sesionId: number): Promise<ListaAsistencia> {
  const { data, error } = await db
    .from("asistencias")
    .select("estado, hora_marcacion, alumnos!inner(id, dni, codigo, nombres, apellidos)")
    .eq("sesion_clase_id", sesionId);
  if (error) throw error;

  const alumnos: AlumnoAsistencia[] = (data ?? []).map((r) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const a = r.alumnos as any;
    return {
      id: a.id,
      dni: a.dni,
      codigo: a.codigo,
      nombres: a.nombres,
      apellidos: a.apellidos,
      estado: r.estado as AlumnoAsistencia["estado"],
      hora_marcacion: r.hora_marcacion,
      hora_formateada: horaLima(r.hora_marcacion),
    };
  });

  return armarLista(alumnos);
}

function armarLista(alumnos: AlumnoAsistencia[]): ListaAsistencia {
  alumnos.sort(
    (a, b) => a.apellidos.localeCompare(b.apellidos, "es") || a.nombres.localeCompare(b.nombres, "es"),
  );
  const asistieron = alumnos.filter((a) => a.estado === "asistio").length;
  return {
    resumen: { total: alumnos.length, asistieron, faltaron: alumnos.length - asistieron },
    alumnos,
  };
}

/** Estado del agente local (latido más reciente). */
export async function estadoDispositivo(db: Db): Promise<EstadoDispositivo> {
  const { data } = await db
    .from("dispositivos")
    .select("id, nombre, arduino_ok, biometrico_ok, mensaje, ultimo_latido")
    .order("ultimo_latido", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();

  const enLinea = !!data?.ultimo_latido && Date.now() - new Date(data.ultimo_latido).getTime() < AGENTE_TIMEOUT_MS;
  return {
    agente_en_linea: enLinea,
    arduino_ok: enLinea && !!data?.arduino_ok,
    biometrico_ok: enLinea && !!data?.biometrico_ok,
    mensaje: enLinea
      ? (data?.mensaje ?? "Agente en línea")
      : "Agente local desconectado: inicia el agente en la PC del laboratorio.",
  };
}

/** Sesión + lista + último comando de hardware + estado del agente. */
export async function detalleSesion(db: Db, sesionId: number) {
  const { data: sesion, error } = await db
    .from("sesiones_clase")
    .select("id, horario_id, fecha, estado, hora_inicio_real, hora_fin_real")
    .eq("id", sesionId)
    .maybeSingle();
  if (error) throw error;
  if (!sesion) return null;

  const [lista, comando, dispositivo] = await Promise.all([
    listaDeSesion(db, sesionId),
    db
      .from("comandos_hardware")
      .select("comando, estado, respuesta")
      .eq("sesion_clase_id", sesionId)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then((r) => r.data),
    estadoDispositivo(db),
  ]);

  return { sesion, ...lista, comando, dispositivo };
}
