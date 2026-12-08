// =========================================================================
// AseGurala - Agente local del laboratorio
//
// Corre en la PC conectada al Arduino (USB) y en la misma red que el ZKTeco.
//  1. Escucha la cola "comandos_hardware" de Supabase (Realtime + revisión periódica)
//     y enciende/apaga el biométrico a través del relé del Arduino.
//  2. Mientras haya clases en curso, se conecta al ZKTeco, recibe cada marcación
//     en tiempo real y la registra con la función registrar_marcacion().
//     Como respaldo, cada N segundos lee todas las marcaciones del equipo.
//  3. Publica un latido en "dispositivos" para que el kiosco muestre el estado.
// =========================================================================

import { createClient } from "@supabase/supabase-js";
import { config } from "./config.mjs";
import { log } from "./log.mjs";
import { Arduino, ArduinoSimulado } from "./arduino.mjs";
import { Biometrico, BiometricoSimulado } from "./biometrico.mjs";

const supabase = createClient(config.supabaseUrl, config.serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const arduino = config.simular ? new ArduinoSimulado() : new Arduino(config.arduino);
const biometrico = config.simular ? new BiometricoSimulado() : new Biometrico(config.zk);

const estado = {
  sesionesActivas: [], // [{ id, hora_inicio_real }]
  enviadas: new Set(), // marcaciones ya registradas: "userId|fecha"
  mensaje: "Iniciando agente...",
  ultimoIntentoArduino: 0,
};

const canalAsistencia = supabase.channel("asistencia");

// ---------- Utilidades ----------

const desdeVentana = (horaInicioReal) => new Date(new Date(horaInicioReal).getTime() - 20 * 60_000);

function inicioVentanaActiva() {
  if (!estado.sesionesActivas.length) return null;
  const min = Math.min(...estado.sesionesActivas.map((s) => new Date(s.hora_inicio_real).getTime()));
  return desdeVentana(min);
}

async function avisarCambio(sesionId) {
  try {
    await canalAsistencia.send({ type: "broadcast", event: "cambio", payload: { sesion_id: sesionId } });
  } catch (e) {
    log.warn(`No se pudo emitir el aviso en tiempo real (${e.message}).`);
  }
}

// ---------- Marcaciones ----------

async function registrar({ userId, marcadoEn }) {
  const clave = `${userId}|${marcadoEn}`;
  if (estado.enviadas.has(clave)) return;

  const { data, error } = await supabase.rpc("registrar_marcacion", {
    p_dispositivo_id: config.dispositivoId,
    p_user_id: userId,
    p_nombre: biometrico.usuarios.get(userId) ?? null,
    p_marcado_en: marcadoEn,
  });

  if (error) {
    log.error(`No se pudo registrar la marcación de ${userId}: ${error.message} (se reintentará).`);
    return;
  }
  estado.enviadas.add(clave);

  if (data.ok && !data.duplicada) {
    log.ok(`${data.mensaje} (sesión ${data.sesion_id})`);
    await avisarCambio(data.sesion_id);
  } else if (!data.ok) {
    log.warn(data.mensaje);
  }
}

/** Respaldo: lee todas las marcaciones del equipo desde "desde" y registra las nuevas. */
async function sincronizar(desde) {
  if (!biometrico.conectado || !desde) return;
  try {
    const marcas = await biometrico.leerMarcaciones();
    const nuevas = marcas.filter((m) => new Date(m.marcadoEn) >= desde && !estado.enviadas.has(`${m.userId}|${m.marcadoEn}`));
    for (const m of nuevas) await registrar(m);
  } catch (e) {
    log.warn(`Sincronización con el ZKTeco falló (${e?.message ?? e}).`);
  }
}

// ---------- Comandos de hardware ----------

let procesando = Promise.resolve();

function procesarPendientes() {
  procesando = procesando.then(procesarCola).catch((e) => log.error(`Cola de comandos: ${e.message}`));
  return procesando;
}

async function procesarCola() {
  const { data: pendientes, error } = await supabase
    .from("comandos_hardware")
    .select("id, comando, sesion_clase_id")
    .eq("estado", "pendiente")
    .order("id");
  if (error) throw error;

  for (const c of pendientes ?? []) {
    // Reclamar el comando (evita procesarlo dos veces)
    const { data: tomado } = await supabase
      .from("comandos_hardware")
      .update({ estado: "en_proceso" })
      .eq("id", c.id)
      .eq("estado", "pendiente")
      .select("id");
    if (!tomado?.length) continue;

    log.info(`Comando #${c.id}: ${c.comando} (sesión ${c.sesion_clase_id})`);
    const r = c.comando === "INICIAR_CLASE" ? await iniciarClase(c) : await finalizarClase(c);

    await supabase
      .from("comandos_hardware")
      .update({ estado: r.ok ? "ok" : "error", respuesta: r.respuesta, procesado_at: new Date().toISOString() })
      .eq("id", c.id);
    (r.ok ? log.ok : log.error)(`Comando #${c.id}: ${r.respuesta}`);
    if (c.sesion_clase_id) await avisarCambio(c.sesion_clase_id);
  }
}

async function iniciarClase(c) {
  const { data: sesion } = await supabase
    .from("sesiones_clase")
    .select("estado")
    .eq("id", c.sesion_clase_id)
    .maybeSingle();
  if (sesion?.estado !== "iniciada") return { ok: true, respuesta: "Omitido: la clase ya no está en curso." };

  const r = await arduino.enviar("INICIAR_CLASE");
  if (r.ok) {
    estado.mensaje = "Relé activado. Esperando arranque del ZKTeco MB10-VL...";
    return { ok: true, respuesta: `${r.respuesta}: biométrico energizado.` };
  }
  // Igual que el sistema original: si el Arduino no responde, la clase sigue
  // (el biométrico puede estar conectado directo a la corriente).
  return { ok: false, respuesta: `${r.respuesta} Si el biométrico está conectado directo a corriente, la asistencia igual se registra.` };
}

async function finalizarClase(c) {
  const { data: sesion } = await supabase
    .from("sesiones_clase")
    .select("hora_inicio_real")
    .eq("id", c.sesion_clase_id)
    .maybeSingle();

  // Antes de cortar la energía, recoger cualquier marcación pendiente.
  if (sesion?.hora_inicio_real) await sincronizar(desdeVentana(sesion.hora_inicio_real));

  const { count } = await supabase
    .from("sesiones_clase")
    .select("id", { count: "exact", head: true })
    .eq("estado", "iniciada");
  if (count) return { ok: true, respuesta: "Otra clase sigue en curso: el biométrico se mantiene encendido." };

  await biometrico.desconectar();
  const r = await arduino.enviar("FINALIZAR_CLASE");
  estado.mensaje = "En espera de inicio de clase.";
  return r.ok ? { ok: true, respuesta: `${r.respuesta}: biométrico apagado.` } : r;
}

// ---------- Ciclo principal ----------

async function revisarSesiones() {
  const { data, error } = await supabase
    .from("sesiones_clase")
    .select("id, hora_inicio_real")
    .eq("estado", "iniciada");
  if (error) throw error;
  estado.sesionesActivas = data ?? [];
}

async function revisarArduino() {
  if (arduino.conectado || Date.now() - estado.ultimoIntentoArduino < 30_000) return;
  estado.ultimoIntentoArduino = Date.now();
  if (await arduino.conectar()) {
    // Abrir el puerto reinicia el Arduino: si hay clase en curso, volver a energizar.
    if (estado.sesionesActivas.length) {
      log.info("Hay una clase en curso: reactivando el relé del biométrico.");
      await arduino.enviar("INICIAR_CLASE");
    }
  }
}

async function latido() {
  const enClase = estado.sesionesActivas.length > 0;
  if (enClase && biometrico.conectado) estado.mensaje = "Biométrico en línea. Escuchando marcaciones...";
  else if (enClase) estado.mensaje = "Clase en curso: esperando conexión con el ZKTeco MB10-VL...";
  else if (!estado.mensaje.startsWith("En espera")) estado.mensaje = "En espera de inicio de clase.";

  const { error } = await supabase.from("dispositivos").upsert({
    id: config.dispositivoId,
    arduino_ok: arduino.conectado,
    biometrico_ok: biometrico.conectado,
    mensaje: estado.mensaje + (config.simular ? " [MODO SIMULADO]" : ""),
    ultimo_latido: new Date().toISOString(),
  });
  if (error) log.error(`Latido: ${error.message}`);
}

async function ciclo() {
  try {
    await revisarSesiones();
    await revisarArduino();
    if (estado.sesionesActivas.length && !biometrico.conectado) await biometrico.conectar(registrar);
    await latido();
  } catch (e) {
    log.error(`Ciclo: ${e.message}`);
  }
}

async function main() {
  log.info(`Agente AseGurala - dispositivo "${config.dispositivoId}"${config.simular ? " [MODO SIMULADO]" : ""}`);

  // Comandos que quedaron a medias si el agente se cerró durante su ejecución
  await supabase.from("comandos_hardware").update({ estado: "pendiente" }).eq("estado", "en_proceso");

  await revisarSesiones();
  estado.ultimoIntentoArduino = Date.now();
  if ((await arduino.conectar()) && estado.sesionesActivas.length) {
    log.info("Hay una clase en curso: reactivando el relé del biométrico.");
    await arduino.enviar("INICIAR_CLASE");
  }

  canalAsistencia.subscribe();
  supabase
    .channel("comandos")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "comandos_hardware" }, () => void procesarPendientes())
    .subscribe((s) => s === "SUBSCRIBED" && log.ok("Escuchando comandos en tiempo real (Supabase Realtime)."));

  await procesarPendientes();
  await ciclo();

  setInterval(ciclo, config.latidoMs);
  setInterval(() => void procesarPendientes(), config.revisionComandosMs);
  setInterval(() => void sincronizar(inicioVentanaActiva()), config.zk.intervaloSyncMs);
}

async function salir() {
  log.info("Cerrando agente...");
  try {
    await supabase
      .from("dispositivos")
      .update({ arduino_ok: false, biometrico_ok: false, mensaje: "Agente detenido.", ultimo_latido: null })
      .eq("id", config.dispositivoId);
    await biometrico.desconectar();
  } finally {
    process.exit(0);
  }
}

process.on("SIGINT", salir);
process.on("SIGTERM", salir);

main().catch((e) => {
  log.error(e.message);
  process.exit(1);
});
