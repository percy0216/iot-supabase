import "server-only";
import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Usuario del panel (validado contra Supabase Auth) o null. */
export async function obtenerUsuario() {
  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

/** Exige sesión de administrador; si no hay, redirige a /login. */
export async function exigirAdmin() {
  const usuario = await obtenerUsuario();
  if (!usuario) redirect("/login");
  return usuario;
}
