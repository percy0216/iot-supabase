// Comunicación serial con el Arduino que controla el relé del biométrico.
// Protocolo (igual que arduino_comando.py del sistema original):
//   PRUEBA          -> OK
//   INICIAR_CLASE   -> CLASE_INICIADA
//   FINALIZAR_CLASE -> CLASE_FINALIZADA

import { log } from "./log.mjs";

export const RESPUESTAS = {
  PRUEBA: "OK",
  INICIAR_CLASE: "CLASE_INICIADA",
  FINALIZAR_CLASE: "CLASE_FINALIZADA",
};

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/** Conexión serial persistente (abrir el puerto reinicia el Arduino, así que se abre una sola vez). */
export class Arduino {
  constructor({ puerto, baudios, timeoutMs }) {
    this.opciones = { puerto, baudios, timeoutMs };
    this.port = null;
    this.parser = null;
    this.conectado = false;
    this.ocupado = Promise.resolve();
  }

  async conectar() {
    if (this.conectado) return true;
    const { SerialPort, ReadlineParser } = await import("serialport");
    try {
      this.port = new SerialPort({ path: this.opciones.puerto, baudRate: this.opciones.baudios, autoOpen: false });
      await new Promise((ok, mal) => this.port.open((e) => (e ? mal(e) : ok())));
      this.parser = this.port.pipe(new ReadlineParser({ delimiter: "\n" }));
      this.port.on("close", () => {
        this.conectado = false;
        log.warn(`Arduino: puerto ${this.opciones.puerto} cerrado.`);
      });
      this.port.on("error", (e) => log.error(`Arduino: ${e.message}`));
      // El Arduino se reinicia al abrir el puerto.
      await esperar(2000);
      this.conectado = true;
      log.ok(`Arduino conectado en ${this.opciones.puerto}.`);
      return true;
    } catch (e) {
      this.conectado = false;
      log.error(`Arduino: no se pudo abrir ${this.opciones.puerto} (${e.message}).`);
      return false;
    }
  }

  /** Envía un comando y espera su confirmación. Serializa las llamadas. */
  enviar(comando) {
    const tarea = this.ocupado.then(() => this.#enviar(comando));
    this.ocupado = tarea.catch(() => {});
    return tarea;
  }

  async #enviar(comando) {
    const esperada = RESPUESTAS[comando];
    if (!esperada) return { ok: false, respuesta: `Comando no válido: ${comando}` };
    if (!(await this.conectar())) {
      return { ok: false, respuesta: `No se pudo comunicar con el Arduino (puerto ${this.opciones.puerto}).` };
    }

    const respuesta = await new Promise((resolver) => {
      const timer = setTimeout(() => {
        this.parser.off("data", onData);
        resolver(null);
      }, this.opciones.timeoutMs);
      const onData = (linea) => {
        const texto = String(linea).trim();
        if (!texto) return;
        clearTimeout(timer);
        this.parser.off("data", onData);
        resolver(texto);
      };
      this.parser.on("data", onData);
      this.port.write(`${comando}\n`, (e) => {
        if (e) {
          clearTimeout(timer);
          this.parser.off("data", onData);
          resolver(`ERROR: ${e.message}`);
        }
      });
    });

    if (respuesta === esperada) return { ok: true, respuesta };
    return { ok: false, respuesta: respuesta ? `Respuesta inesperada: ${respuesta}` : "El Arduino no respondió." };
  }
}

/** Arduino simulado para pruebas sin hardware. */
export class ArduinoSimulado {
  conectado = true;
  async conectar() {
    return true;
  }
  async enviar(comando) {
    await esperar(300);
    log.info(`[SIMULADO] Arduino recibió ${comando} -> ${RESPUESTAS[comando]}`);
    return { ok: true, respuesta: RESPUESTAS[comando] };
  }
}
