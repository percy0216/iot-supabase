import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { envPublico } from "@/lib/env";

/**
 * Cliente con la sesión del usuario (panel admin). Respeta RLS.
 * Con Cache Components, debe llamarse dentro de un <Suspense>, una Server Action o un Route Handler.
 */
export async function crearClienteServidor() {
  await connection(); // Supabase Auth usa la hora actual para validar la sesión
  const cookieStore = await cookies();
  const { url, anonKey } = envPublico();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(lista) {
        try {
          lista.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Llamado desde un Server Component: el proxy se encarga de refrescar la sesión.
        }
      },
    },
  });
}
