// Configuración del agente (variables en agente/.env, ver .env.example)

function requerida(nombre) {
  const v = process.env[nombre];
  if (!v) {
    console.error(`Falta la variable ${nombre} en agente/.env (ver agente/.env.example).`);
    process.exit(1);
  }
  return v;
}

const num = (nombre, defecto) => Number(process.env[nombre] ?? defecto);

export const config = {
  simular: process.argv.includes("--simular") || process.env.SIMULAR === "1",
  supabaseUrl: requerida("SUPABASE_URL"),
  serviceRoleKey: requerida("SUPABASE_SERVICE_ROLE_KEY"),
  dispositivoId: process.env.DISPOSITIVO_ID ?? "lab-1",

  arduino: {
    puerto: process.env.ARDUINO_PUERTO ?? "COM8",
    baudios: num("ARDUINO_BAUDIOS", 9600),
    timeoutMs: num("ARDUINO_TIMEOUT_MS", 4000),
  },

  zk: {
    ip: process.env.ZK_IP ?? "192.168.1.201",
    puerto: num("ZK_PUERTO", 4370),
    timeoutMs: num("ZK_TIMEOUT_MS", 10000),
    puertoUdpLocal: num("ZK_PUERTO_UDP_LOCAL", 5200),
    // Respaldo: cada cuánto se leen todas las marcaciones del equipo durante una clase
    intervaloSyncMs: num("ZK_INTERVALO_SYNC_MS", 10000),
    // Tiempo que tarda el ZKTeco en arrancar después de activar el relé
    arranqueMs: num("ZK_ARRANQUE_MS", 12000),
  },

  latidoMs: 5000,
  revisionComandosMs: 5000,
};
