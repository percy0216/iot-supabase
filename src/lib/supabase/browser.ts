"use client";

import { createBrowserClient } from "@supabase/ssr";

/** Cliente del navegador: solo se usa para escuchar el canal Realtime de asistencia. */
export function crearClienteNavegador() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
