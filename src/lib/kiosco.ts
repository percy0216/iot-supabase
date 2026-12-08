import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { envServidor } from "@/lib/env";
import { obtenerUsuario } from "@/lib/auth";

export const COOKIE_KIOSCO = "asegurala_kiosco";
const DURACION_SEGUNDOS = 60 * 60 * 24 * 365;

function firmar(payload: string) {
  return createHmac("sha256", envServidor().kioscoSecret).update(payload).digest("base64url");
}

/** Genera el valor de la cookie que habilita un equipo como kiosco. */
export function crearTokenKiosco() {
  const expira = Math.floor(Date.now() / 1000) + DURACION_SEGUNDOS;
  const payload = `v1.${expira}`;
  return { valor: `${payload}.${firmar(payload)}`, maxAge: DURACION_SEGUNDOS };
}

export function tokenKioscoValido(valor: string | undefined): boolean {
  if (!valor) return false;
  const [version, expira, firma] = valor.split(".");
  if (version !== "v1" || !expira || !firma) return false;
  if (Number(expira) < Date.now() / 1000) return false;
  const esperada = Buffer.from(firmar(`${version}.${expira}`));
  const recibida = Buffer.from(firma);
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
}

/**
 * ¿Quién está usando el kiosco? Un equipo habilitado (cookie firmada)
 * o un administrador con sesión. null = no autorizado.
 */
export async function autorizarKiosco(): Promise<"kiosco" | "admin" | null> {
  await connection(); // siempre en tiempo de request (usa la hora actual)
  const cookieStore = await cookies();
  if (tokenKioscoValido(cookieStore.get(COOKIE_KIOSCO)?.value)) return "kiosco";
  if (await obtenerUsuario()) return "admin";
  return null;
}

export function noAutorizado() {
  return Response.json(
    { ok: false, mensaje: "Este equipo no está habilitado como kiosco de asistencia." },
    { status: 401 },
  );
}
