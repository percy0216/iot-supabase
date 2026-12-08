"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { PostgrestError } from "@supabase/supabase-js";
import { exigirAdmin } from "@/lib/auth";
import { COOKIE_KIOSCO, crearTokenKiosco } from "@/lib/kiosco";
import { crearClienteServidor } from "@/lib/supabase/server";

export type Resultado = { ok: boolean; mensaje: string } | null;

const TABLAS_CON_ESTADO = ["docentes", "cursos", "alumnos", "horarios", "curso_alumno"] as const;
type TablaConEstado = (typeof TABLAS_CON_ESTADO)[number];

function texto(fd: FormData, campo: string) {
  return String(fd.get(campo) ?? "").trim();
}

function mayus(fd: FormData, campo: string) {
  return texto(fd, campo).toUpperCase();
}

function errorAmigable(error: PostgrestError, duplicado = "Ya existe un registro con esos datos."): Resultado {
  if (error.code === "23505") return { ok: false, mensaje: duplicado };
  if (error.code === "23503" || error.code === "23001") {
    return {
      ok: false,
      mensaje: "No se puede eliminar porque tiene historial de asistencia. Desactívelo en su lugar.",
    };
  }
  if (error.code === "23514") return { ok: false, mensaje: "Datos inválidos (revise horas y día)." };
  console.error(error);
  return { ok: false, mensaje: "Ocurrió un error al guardar." };
}

async function db() {
  await exigirAdmin();
  return crearClienteServidor();
}

// ---------- Sesión ----------

export async function iniciarSesion(_prev: Resultado, fd: FormData): Promise<Resultado> {
  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({
    email: texto(fd, "email"),
    password: String(fd.get("password") ?? ""),
  });
  if (error) return { ok: false, mensaje: "El correo o la contraseña no son correctos." };
  redirect("/admin");
}

export async function cerrarSesion() {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  redirect("/login");
}

// ---------- Kiosco ----------

export async function habilitarKiosco() {
  await exigirAdmin();
  const { valor, maxAge } = crearTokenKiosco();
  (await cookies()).set(COOKIE_KIOSCO, valor, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
  refresh();
}

export async function deshabilitarKiosco() {
  await exigirAdmin();
  (await cookies()).delete(COOKIE_KIOSCO);
  refresh();
}

// ---------- Genéricas ----------

export async function cambiarEstado(tabla: TablaConEstado, id: number, estado: boolean): Promise<Resultado> {
  if (!TABLAS_CON_ESTADO.includes(tabla)) return { ok: false, mensaje: "Operación no permitida." };
  const supabase = await db();
  const { error } = await supabase.from(tabla).update({ estado }).eq("id", id);
  if (error) return errorAmigable(error);
  refresh();
  return { ok: true, mensaje: estado ? "Activado." : "Desactivado." };
}

export async function eliminar(tabla: TablaConEstado, id: number): Promise<Resultado> {
  if (!TABLAS_CON_ESTADO.includes(tabla)) return { ok: false, mensaje: "Operación no permitida." };
  const supabase = await db();
  const { error } = await supabase.from(tabla).delete().eq("id", id);
  if (error) return errorAmigable(error);
  refresh();
  return { ok: true, mensaje: "Eliminado correctamente." };
}

// ---------- Docentes ----------

export async function crearDocente(_prev: Resultado, fd: FormData): Promise<Resultado> {
  const dni = texto(fd, "dni");
  if (!/^\d{8}$/.test(dni)) return { ok: false, mensaje: "El DNI debe tener 8 dígitos." };
  const supabase = await db();
  const { error } = await supabase.from("docentes").insert({
    dni,
    nombres: mayus(fd, "nombres"),
    apellidos: mayus(fd, "apellidos"),
    email: texto(fd, "email") || null,
  });
  if (error) return errorAmigable(error, "Ya existe un docente con ese DNI.");
  refresh();
  return { ok: true, mensaje: "Docente registrado correctamente." };
}

// ---------- Cursos ----------

export async function crearCurso(_prev: Resultado, fd: FormData): Promise<Resultado> {
  const supabase = await db();
  const { error } = await supabase.from("cursos").insert({ codigo: mayus(fd, "codigo"), nombre: mayus(fd, "nombre") });
  if (error) return errorAmigable(error, "Ya existe un curso con ese código.");
  refresh();
  return { ok: true, mensaje: "Curso creado correctamente." };
}

// ---------- Alumnos ----------

export async function crearAlumno(_prev: Resultado, fd: FormData): Promise<Resultado> {
  const dni = texto(fd, "dni");
  if (!/^\d{8,20}$/.test(dni)) return { ok: false, mensaje: "DNI inválido." };
  const supabase = await db();
  const { error } = await supabase.from("alumnos").insert({
    dni,
    codigo: texto(fd, "codigo") || null,
    nombres: mayus(fd, "nombres"),
    apellidos: mayus(fd, "apellidos"),
    email: texto(fd, "email") || null,
  });
  if (error) return errorAmigable(error, "Ya existe un alumno con ese DNI o ID biométrico.");
  refresh();
  return { ok: true, mensaje: "Alumno registrado correctamente." };
}

// ---------- Matrícula ----------

export async function matricularAlumno(_prev: Resultado, fd: FormData): Promise<Resultado> {
  const cursoId = Number(fd.get("curso_id"));
  const identificador = texto(fd, "identificador");
  const seccion = mayus(fd, "seccion") || null;
  const supabase = await db();

  const { data: alumno } = await supabase
    .from("alumnos")
    .select("id, apellidos, nombres")
    .or(`dni.eq.${identificador.replace(/[^\w-]/g, "")},codigo.eq.${identificador.replace(/[^\w-]/g, "")}`)
    .limit(1)
    .maybeSingle();
  if (!alumno) return { ok: false, mensaje: "No existe un alumno con ese DNI o ID biométrico." };

  const { error } = await supabase
    .from("curso_alumno")
    .upsert({ curso_id: cursoId, alumno_id: alumno.id, seccion, estado: true }, { onConflict: "curso_id,alumno_id" });
  if (error) return errorAmigable(error);
  refresh();
  return { ok: true, mensaje: `${alumno.apellidos}, ${alumno.nombres} matriculado.` };
}

// ---------- Horarios ----------

export async function crearHorario(_prev: Resultado, fd: FormData): Promise<Resultado> {
  const docenteId = Number(fd.get("docente_id"));
  const cursoId = Number(fd.get("curso_id"));
  const dia = Number(fd.get("dia_semana"));
  const inicio = texto(fd, "hora_inicio");
  const fin = texto(fd, "hora_fin");
  if (!docenteId || !cursoId) return { ok: false, mensaje: "Seleccione docente y curso." };
  if (!(dia >= 1 && dia <= 7)) return { ok: false, mensaje: "Día inválido." };
  if (!inicio || !fin || fin <= inicio) return { ok: false, mensaje: "La hora de fin debe ser mayor que la de inicio." };

  const supabase = await db();
  const { data: dc, error } = await supabase
    .from("docente_curso")
    .upsert({ docente_id: docenteId, curso_id: cursoId, estado: true }, { onConflict: "docente_id,curso_id" })
    .select("id")
    .single();
  if (error) return errorAmigable(error);

  const { error: e2 } = await supabase.from("horarios").insert({
    docente_curso_id: dc.id,
    seccion: mayus(fd, "seccion") || "A",
    dia_semana: dia,
    hora_inicio: inicio,
    hora_fin: fin,
  });
  if (e2) return errorAmigable(e2);
  refresh();
  return { ok: true, mensaje: "Horario y asignación guardados correctamente." };
}
