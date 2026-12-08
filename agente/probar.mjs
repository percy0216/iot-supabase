// Pruebas rápidas del hardware (equivalentes a prueba_arduino.py y probar_biometrico.py):
//   npm run probar-arduino
//   npm run probar-biometrico

import { createRequire } from "node:module";
import { Arduino } from "./arduino.mjs";
import { aIsoLima } from "./biometrico.mjs";

const require = createRequire(import.meta.url);
const queProbar = process.argv[2];

if (queProbar === "arduino") {
  const puerto = process.env.ARDUINO_PUERTO ?? "COM8";
  const arduino = new Arduino({ puerto, baudios: Number(process.env.ARDUINO_BAUDIOS ?? 9600), timeoutMs: 4000 });
  const r = await arduino.enviar("PRUEBA");
  console.log(r.ok ? `COMUNICACIÓN CORRECTA (${r.respuesta})` : `FALLÓ: ${r.respuesta}`);
  process.exit(r.ok ? 0 : 1);
}

if (queProbar === "biometrico") {
  const ZKLib = require("node-zklib");
  const ip = process.env.ZK_IP ?? "192.168.1.201";
  const zk = new ZKLib(ip, Number(process.env.ZK_PUERTO ?? 4370), 10000, 5200);
  try {
    await zk.createSocket();
    console.log(`BIOMÉTRICO CONECTADO (${ip})`);
    const { data: usuarios } = await zk.getUsers();
    console.log(`Usuarios registrados: ${usuarios.length}`);
    for (const u of usuarios) console.log(`  - ID: ${u.userId} | Nombre: ${u.name}`);
    const { data: registros } = await zk.getAttendances();
    console.log(`Marcaciones en el equipo: ${registros.length}`);
    for (const r of registros.slice(-15)) console.log(`  - ID ${r.deviceUserId} | ${aIsoLima(r.recordTime)}`);
    await zk.disconnect();
    process.exit(0);
  } catch (e) {
    console.error("ERROR:", e?.message ?? e);
    process.exit(1);
  }
}

console.log("Uso: npm run probar-arduino | npm run probar-biometrico");
