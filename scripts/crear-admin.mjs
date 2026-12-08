// Crea (o actualiza la contraseña de) un usuario del panel administrativo en Supabase Auth.
// Uso: npm run crear-admin -- correo@dominio.com "contraseña-segura"
import { createClient } from "@supabase/supabase-js";

const [email, password] = process.argv.slice(2);
if (!email || !password) {
  console.error('Uso: npm run crear-admin -- correo@dominio.com "contraseña"');
  process.exit(1);
}
if (password.length < 8) {
  console.error("La contraseña debe tener al menos 8 caracteres.");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
const { data, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true });

if (error?.code === "email_exists") {
  const { data: lista } = await supabase.auth.admin.listUsers({ perPage: 1000 });
  const usuario = lista.users.find((u) => u.email === email);
  const { error: e2 } = await supabase.auth.admin.updateUserById(usuario.id, { password });
  if (e2) throw e2;
  console.log(`Contraseña actualizada para ${email}.`);
} else if (error) {
  console.error("Error:", error.message);
  process.exit(1);
} else {
  console.log(`Administrador creado: ${data.user.email}`);
}
