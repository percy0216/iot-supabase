import "server-only";
import { createClient } from "@supabase/supabase-js";
import { envPublico, envServidor } from "@/lib/env";

/**
 * Cliente con service role: ignora RLS. Usar SOLO en el servidor y
 * SIEMPRE después de validar quién llama (admin o kiosco habilitado).
 */
export function crearClienteServicio() {
  const { url } = envPublico();
  const { serviceRoleKey } = envServidor();
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
