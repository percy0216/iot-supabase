// Conexión con el ZKTeco MB10-VL por Ethernet (protocolo ZK, puerto 4370).

import { createInterface } from "node:readline";
import { createRequire } from "node:module";
import { log } from "./log.mjs";

const require = createRequire(import.meta.url);

/**
 * node-zklib arma las fechas con la hora local de la PC. El reloj del ZKTeco
 * está en hora de Perú (UTC-5, sin horario de verano), así que tomamos los
 * componentes y los fijamos explícitamente en -05:00.
 */
export function aIsoLima(fecha) {
  const d = fecha instanceof Date ? fecha : new Date(fecha);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}-05:00`;
}

export class Biometrico {
  constructor({ ip, puerto, timeoutMs, puertoUdpLocal }) {
    this.opciones = { ip, puerto, timeoutMs, puertoUdpLocal };
    this.zk = null;
    this.conectado = false;
    this.usuarios = new Map(); // userId -> nombre registrado en el equipo
  }

  /** Conecta, carga los usuarios del equipo y activa el aviso en tiempo real. */
  async conectar(alMarcar) {
    if (this.conectado) return true;
    const ZKLib = require("node-zklib");
    const { ip, puerto, timeoutMs, puertoUdpLocal } = this.opciones;
    this.zk = new ZKLib(ip, puerto, timeoutMs, puertoUdpLocal);
    try {
      await this.zk.createSocket(
        (e) => {
          log.warn(`ZKTeco: error de socket (${e?.message ?? e}).`);
          this.conectado = false;
        },
        () => {
          log.warn("ZKTeco: conexión cerrada.");
          this.conectado = false;
        },
      );
      this.conectado = true;
      log.ok(`ZKTeco conectado en ${ip}:${puerto}.`);

      try {
        const { data } = await this.zk.getUsers();
        this.usuarios = new Map((data ?? []).map((u) => [String(u.userId).trim(), String(u.name ?? "").trim()]));
        log.info(`ZKTeco: ${this.usuarios.size} usuarios registrados en el equipo.`);
      } catch (e) {
        log.warn(`ZKTeco: no se pudo leer la lista de usuarios (${e?.message ?? e}).`);
      }

      await this.zk.getRealTimeLogs((r) => {
        if (!r?.userId) return;
        alMarcar({ userId: String(r.userId).trim(), marcadoEn: aIsoLima(r.attTime) });
      });
      return true;
    } catch (e) {
      this.conectado = false;
      await this.desconectar();
      log.info(`ZKTeco no disponible todavía (${e?.message ?? e}).`);
      return false;
    }
  }

  /** Todas las marcaciones guardadas en el equipo. */
  async leerMarcaciones() {
    if (!this.conectado) return [];
    const { data } = await this.zk.getAttendances();
    return (data ?? []).map((r) => ({ userId: String(r.deviceUserId).trim(), marcadoEn: aIsoLima(r.recordTime) }));
  }

  async desconectar() {
    try {
      await this.zk?.disconnect();
    } catch {
      /* ya estaba desconectado */
    }
    this.zk = null;
    this.conectado = false;
  }
}

/**
 * Biométrico simulado: escriba en la consola el ID biométrico de un alumno
 * (p. ej. "5") y presione Enter para simular que marcó su huella.
 */
export class BiometricoSimulado {
  conectado = false;
  usuarios = new Map();
  #alMarcar = null;
  #marcas = [];

  constructor() {
    const rl = createInterface({ input: process.stdin });
    rl.on("line", (linea) => {
      const userId = linea.trim();
      if (!userId) return;
      if (!this.conectado) {
        log.warn("[SIMULADO] El biométrico está apagado (no hay clase iniciada).");
        return;
      }
      const marca = { userId, marcadoEn: aIsoLima(new Date()) };
      this.#marcas.push(marca);
      this.#alMarcar?.(marca);
    });
  }

  async conectar(alMarcar) {
    this.#alMarcar = alMarcar;
    if (!this.conectado) {
      this.conectado = true;
      log.ok("[SIMULADO] ZKTeco encendido. Escriba un ID biométrico y presione Enter para simular una marcación.");
    }
    return true;
  }

  async leerMarcaciones() {
    return [...this.#marcas];
  }

  async desconectar() {
    if (this.conectado) log.info("[SIMULADO] ZKTeco apagado.");
    this.conectado = false;
  }
}
