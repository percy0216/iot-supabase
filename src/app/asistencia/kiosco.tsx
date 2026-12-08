"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { crearClienteNavegador } from "@/lib/supabase/browser";
import { DIAS } from "@/lib/tiempo";
import type { DetalleSesion, EstadoDispositivo, HorarioDocente, ListaAsistencia } from "@/lib/tipos";

interface Docente {
  id: number;
  dni: string;
  nombres: string;
  apellidos: string;
}

const LISTA_VACIA: ListaAsistencia = { resumen: { total: 0, asistieron: 0, faltaron: 0 }, alumnos: [] };
const INTERVALO_MS = 3000;

async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { ...init, headers: { Accept: "application/json", "Content-Type": "application/json" } });
  const data = await r.json().catch(() => ({ ok: false, mensaje: `Error HTTP ${r.status}` }));
  return data as T;
}

export function Kiosco() {
  const [dni, setDni] = useState("");
  const [mensaje, setMensaje] = useState("Escanee o digite el DNI del docente y presione Enter.");
  const [buscando, setBuscando] = useState(false);
  const [docente, setDocente] = useState<Docente | null>(null);
  const [horarios, setHorarios] = useState<HorarioDocente[]>([]);
  const [horarioId, setHorarioId] = useState<number | null>(null);
  const [sesionId, setSesionId] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<DetalleSesion | null>(null);
  const [padron, setPadron] = useState<ListaAsistencia>(LISTA_VACIA);
  const [procesando, setProcesando] = useState(false);

  const campoDni = useRef<HTMLInputElement>(null);
  const lectura = useRef({ buffer: "", ultimo: 0 });
  const sesionRef = useRef<number | null>(null);

  const horario = horarios.find((h) => h.id === horarioId) ?? null;

  // ---------- Carga de la sesión ----------
  const cargarSesion = useCallback(async (id: number) => {
    const data = await pedir<DetalleSesion & { ok: boolean; mensaje?: string }>(`/api/kiosco/sesiones/${id}`);
    if (data.ok && sesionRef.current === id) setDetalle(data);
  }, []);

  useEffect(() => {
    sesionRef.current = sesionId;
    if (sesionId) void cargarSesion(sesionId);
  }, [sesionId, cargarSesion]);

  // Mientras la clase está activa (o hay un comando de hardware en curso) refrescamos periódicamente.
  const activa =
    !!sesionId &&
    (!detalle ||
      detalle.sesion.estado === "iniciada" ||
      detalle.comando?.estado === "pendiente" ||
      detalle.comando?.estado === "en_proceso");

  useEffect(() => {
    if (!sesionId || !activa) return;
    const t = setInterval(() => void cargarSesion(sesionId), INTERVALO_MS);
    return () => clearInterval(t);
  }, [sesionId, activa, cargarSesion]);

  // Realtime: el agente avisa cada marcación nueva y la lista se actualiza al instante.
  useEffect(() => {
    let supabase: ReturnType<typeof crearClienteNavegador>;
    try {
      supabase = crearClienteNavegador();
    } catch {
      return;
    }
    const canal = supabase
      .channel("asistencia")
      .on("broadcast", { event: "cambio" }, ({ payload }) => {
        const id = Number(payload?.sesion_id);
        if (id && id === sesionRef.current) void cargarSesion(id);
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(canal);
    };
  }, [cargarSesion]);

  // ---------- Docente ----------
  const reiniciar = useCallback(() => {
    setDocente(null);
    setHorarios([]);
    setHorarioId(null);
    setSesionId(null);
    setDetalle(null);
    setPadron(LISTA_VACIA);
  }, []);

  const buscarDocente = useCallback(
    async (valor: string) => {
      if (buscando) return;
      setBuscando(true);
      reiniciar();
      setMensaje("Consultando docente...");
      try {
        const r = await pedir<{
          encontrado: boolean;
          mensaje?: string;
          docente?: Docente;
          horarios?: HorarioDocente[];
        }>(`/api/kiosco/docente/${encodeURIComponent(valor)}`);
        if (!r.encontrado || !r.docente) {
          setMensaje(r.mensaje ?? "Docente no encontrado.");
          setDni("");
          return;
        }
        setDocente(r.docente);
        setHorarios(r.horarios ?? []);
        setMensaje("Docente identificado. Seleccione el curso para cargar la lista de alumnos.");
      } catch {
        setMensaje("No se pudo consultar el servidor.");
      } finally {
        setBuscando(false);
      }
    },
    [buscando, reiniciar],
  );

  // Lector de código de barras / teclado: dígitos rápidos (<200 ms) + Enter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const activo = document.activeElement;
      if (activo === campoDni.current) return; // el input maneja su propio Enter
      if (activo instanceof HTMLSelectElement || activo instanceof HTMLButtonElement) {
        if (!/^[0-9]$/.test(e.key)) return;
      }

      if (/^[0-9]$/.test(e.key)) {
        const ahora = Date.now();
        if (ahora - lectura.current.ultimo > 200) lectura.current.buffer = "";
        lectura.current.ultimo = ahora;
        lectura.current.buffer = (lectura.current.buffer + e.key).slice(-8);
        setDni(lectura.current.buffer);
        return;
      }

      if (e.key === "Enter" && lectura.current.buffer.length === 8) {
        e.preventDefault();
        const valor = lectura.current.buffer;
        lectura.current.buffer = "";
        void buscarDocente(valor);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [buscarDocente]);

  // ---------- Selección de curso ----------
  async function seleccionarHorario(valor: string) {
    const id = Number(valor) || null;
    setHorarioId(id);
    setDetalle(null);
    setPadron(LISTA_VACIA);
    const h = horarios.find((x) => x.id === id);
    if (!h) {
      setSesionId(null);
      return;
    }
    if (h.sesion_id) {
      setSesionId(h.sesion_id);
      setMensaje(h.sesion_estado === "iniciada" ? "Clase en curso." : "Esta clase ya fue finalizada hoy.");
      return;
    }
    setSesionId(null);
    setMensaje(
      h.puede_iniciar
        ? "Curso seleccionado. Presione INICIAR CLASE para encender el biométrico."
        : "Fuera del horario permitido (se habilita 10 min antes del inicio).",
    );
    const r = await pedir<ListaAsistencia & { ok: boolean }>(`/api/kiosco/padron?horario_id=${h.id}`);
    if (r.ok) setPadron({ resumen: r.resumen, alumnos: r.alumnos });
  }

  // ---------- Iniciar / finalizar ----------
  const estadoSesion = detalle?.sesion.estado ?? horario?.sesion_estado ?? null;
  const modo: "iniciar" | "finalizar" | "finalizada" | "bloqueado" = !horario
    ? "bloqueado"
    : estadoSesion === "iniciada"
      ? "finalizar"
      : estadoSesion === "finalizada"
        ? "finalizada"
        : horario.puede_iniciar
          ? "iniciar"
          : "bloqueado";

  async function accionPrincipal() {
    if (!horario || procesando) return;
    setProcesando(true);
    try {
      if (modo === "iniciar") {
        setMensaje("Iniciando clase...");
        const r = await pedir<{ ok: boolean; mensaje: string; sesion_id?: number }>("/api/kiosco/sesiones", {
          method: "POST",
          body: JSON.stringify({ horario_id: horario.id }),
        });
        setMensaje(r.mensaje);
        if (r.sesion_id) {
          setHorarios((hs) =>
            hs.map((h) =>
              h.id === horario.id ? { ...h, sesion_id: r.sesion_id!, sesion_estado: "iniciada", puede_iniciar: false } : h,
            ),
          );
          setSesionId(r.sesion_id);
        }
      } else if (modo === "finalizar" && sesionId) {
        if (!confirm("¿Finalizar la clase y apagar el biométrico?")) return;
        setMensaje("Finalizando clase...");
        const r = await pedir<{ ok: boolean; mensaje: string }>(`/api/kiosco/sesiones/${sesionId}/finalizar`, {
          method: "POST",
        });
        setMensaje(r.mensaje);
        if (r.ok) {
          setHorarios((hs) => hs.map((h) => (h.id === horario.id ? { ...h, sesion_estado: "finalizada" } : h)));
          await cargarSesion(sesionId);
        }
      }
    } catch {
      setMensaje("No se pudo procesar la operación.");
    } finally {
      setProcesando(false);
    }
  }

  const lista = sesionId ? (detalle ?? LISTA_VACIA) : padron;
  const urlReporte = sesionId
    ? `/api/reportes/asistencia?sesion_id=${sesionId}`
    : horario
      ? `/api/reportes/asistencia?horario_id=${horario.id}`
      : null;

  return (
    <main className="mx-auto w-full max-w-5xl p-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="rounded-xl bg-primario p-3 text-2xl" aria-hidden>
            🖐️
          </div>
          <div>
            <h1 className="text-2xl font-bold">Control de Asistencia</h1>
            <p className="text-sm text-tenue">Terminal docente · Biométrico ZKTeco MB10-VL</p>
          </div>
        </div>
        <a href="/admin" className="btn btn-secundario">
          Panel administrativo
        </a>
      </header>

      <section className="tarjeta mb-5">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (/^\d{8}$/.test(dni)) void buscarDocente(dni);
            else setMensaje("El DNI debe tener 8 dígitos.");
          }}
        >
          <div className="min-w-60 flex-1">
            <label htmlFor="dni" className="etiqueta">
              DNI DEL DOCENTE
            </label>
            <input
              id="dni"
              ref={campoDni}
              className="campo font-mono text-lg tracking-widest"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              placeholder="########"
              value={dni}
              onChange={(e) => setDni(e.target.value.replace(/\D/g, "").slice(0, 8))}
            />
          </div>
          <button type="submit" className="btn" disabled={buscando}>
            {buscando ? "Buscando..." : "Buscar"}
          </button>
          {docente && (
            <button
              type="button"
              className="btn btn-secundario"
              onClick={() => {
                reiniciar();
                setDni("");
                setMensaje("Escanee o digite el DNI del docente y presione Enter.");
              }}
            >
              Cambiar docente
            </button>
          )}
        </form>
        <p className="mt-3 text-sm text-tenue" role="status">
          {mensaje}
        </p>
      </section>

      {docente && (
        <section className="tarjeta mb-5">
          <div className="mb-4">
            <h2 className="text-lg font-bold">
              {docente.nombres} {docente.apellidos}
            </h2>
            <p className="text-sm text-tenue">DNI: {docente.dni}</p>
          </div>

          <label htmlFor="curso" className="etiqueta">
            CURSO ASIGNADO
          </label>
          <select
            id="curso"
            className="campo mb-4"
            value={horarioId ?? ""}
            onChange={(e) => void seleccionarHorario(e.target.value)}
          >
            <option value="">
              -- Seleccione un curso asignado ({horarios.length} disponible{horarios.length === 1 ? "" : "s"}) --
            </option>
            {horarios.map((h) => (
              <option key={h.id} value={h.id}>
                {h.codigo} - {h.nombre} (Sección {h.seccion} | {DIAS[h.dia_semana]} {h.hora_inicio.slice(0, 5)}-
                {h.hora_fin.slice(0, 5)})
                {h.sesion_estado === "iniciada"
                  ? " [EN CURSO]"
                  : h.sesion_estado === "finalizada"
                    ? " [FINALIZADA]"
                    : h.puede_iniciar
                      ? " [HABILITADO]"
                      : ""}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={`btn flex-1 py-3 ${modo === "iniciar" ? "btn-verde" : modo === "finalizar" ? "btn-rojo" : ""}`}
              disabled={procesando || modo === "bloqueado" || modo === "finalizada"}
              onClick={() => void accionPrincipal()}
            >
              {procesando
                ? "Procesando..."
                : modo === "iniciar"
                  ? "INICIAR CLASE Y ENCENDER BIOMÉTRICO"
                  : modo === "finalizar"
                    ? "FINALIZAR CLASE Y APAGAR BIOMÉTRICO"
                    : modo === "finalizada"
                      ? "CLASE FINALIZADA"
                      : horario
                        ? "FUERA DE HORARIO"
                        : "SELECCIONE UN CURSO PARA CONTINUAR"}
            </button>
            {sesionId && (
              <button type="button" className="btn btn-secundario" onClick={() => void cargarSesion(sesionId)}>
                Actualizar
              </button>
            )}
            {urlReporte && (
              <>
                <a href={urlReporte} target="_blank" rel="noopener" className="btn">
                  Exportar PDF
                </a>
                <a href={`${urlReporte}&formato=xlsx`} className="btn btn-secundario">
                  Excel
                </a>
              </>
            )}
          </div>

          {detalle && <EstadoHardware detalle={detalle} />}
        </section>
      )}

      {horario && <TablaAsistencia lista={lista} titulo={`${horario.codigo} - ${horario.nombre}`} />}
    </main>
  );
}

function EstadoHardware({ detalle }: { detalle: DetalleSesion }) {
  const d: EstadoDispositivo = detalle.dispositivo;
  const c = detalle.comando;
  // La pantalla deja de refrescar al terminar la clase, así que el último latido del agente
  // puede ser de antes del apagado: si el agente confirmó el apagado, se refleja aquí.
  const apagado =
    detalle.sesion.estado === "finalizada" &&
    c?.comando === "FINALIZAR_CLASE" &&
    c.estado === "ok" &&
    !!c.respuesta?.includes("apagado");
  const textoComando = !c
    ? null
    : c.estado === "pendiente" || c.estado === "en_proceso"
      ? c.comando === "INICIAR_CLASE"
        ? "Encendiendo biométrico (relé)..."
        : "Sincronizando marcaciones y apagando biométrico..."
      : c.estado === "error"
        ? `Error de hardware: ${c.respuesta ?? "sin detalle"}`
        : c.comando === "INICIAR_CLASE"
          ? "Relé activado."
          : (c.respuesta ?? "Biométrico apagado.");
  const biometricoOk = d.biometrico_ok && !apagado;

  return (
    <div className="mt-4 grid gap-2 rounded-xl border border-borde bg-fondo p-3 text-sm sm:grid-cols-3">
      <Indicador ok={d.agente_en_linea} texto={d.agente_en_linea ? "Agente local en línea" : "Agente local desconectado"} />
      <Indicador ok={d.arduino_ok} texto={d.arduino_ok ? "Arduino conectado" : "Arduino sin conexión"} />
      <Indicador
        ok={biometricoOk}
        texto={biometricoOk ? "ZKTeco en línea" : apagado ? "ZKTeco apagado" : "ZKTeco sin conexión"}
      />
      <p className="text-tenue sm:col-span-3">{apagado ? "Clase finalizada. En espera de la siguiente clase." : d.mensaje}</p>
      {textoComando && (
        <p className={`sm:col-span-3 ${c?.estado === "error" ? "text-red-400" : "text-blue-300"}`}>{textoComando}</p>
      )}
    </div>
  );
}

function Indicador({ ok, texto }: { ok: boolean; texto: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className={`size-2.5 rounded-full ${ok ? "bg-green-500 shadow-[0_0_8px] shadow-green-500" : "bg-slate-500"}`} />
      {texto}
    </span>
  );
}

function TablaAsistencia({ lista, titulo }: { lista: ListaAsistencia; titulo: string }) {
  const { resumen, alumnos } = lista;
  return (
    <section className="tarjeta">
      <div className="mb-4">
        <h2 className="text-lg font-bold">LISTA DE ASISTENCIA</h2>
        <p className="text-sm text-tenue">{titulo}</p>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-3">
        <Kpi titulo="TOTAL ALUMNOS" valor={resumen.total} color="text-blue-300" />
        <Kpi titulo="ASISTIERON" valor={resumen.asistieron} color="text-green-400" />
        <Kpi titulo="PENDIENTES / FALTAS" valor={resumen.faltaron} color="text-red-400" />
      </div>

      <div className="max-h-[60vh] overflow-auto rounded-lg border border-borde">
        <table className="tabla">
          <thead className="sticky top-0">
            <tr>
              <th>N°</th>
              <th>ID Biométrico / DNI</th>
              <th>Apellidos y Nombres</th>
              <th>Hora marcación</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {alumnos.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-tenue">
                  No hay alumnos matriculados en este curso.
                </td>
              </tr>
            )}
            {alumnos.map((a, i) => (
              <tr key={a.id} className={a.estado === "asistio" ? "bg-green-950/40" : undefined}>
                <td>{i + 1}</td>
                <td className="font-mono">
                  {a.codigo ?? "-"} / {a.dni}
                </td>
                <td>
                  {a.apellidos}, {a.nombres}
                </td>
                <td className="font-mono">{a.hora_formateada}</td>
                <td>
                  {a.estado === "asistio" ? (
                    <span className="rounded bg-green-900 px-2 py-0.5 text-xs font-bold text-green-300">ASISTIÓ</span>
                  ) : (
                    <span className="rounded bg-red-950 px-2 py-0.5 text-xs font-bold text-red-300">FALTA</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Kpi({ titulo, valor, color }: { titulo: string; valor: number; color: string }) {
  return (
    <div className="rounded-xl border border-borde bg-fondo p-3">
      <div className="text-xs text-tenue">{titulo}</div>
      <div className={`text-3xl font-bold ${color}`}>{valor}</div>
    </div>
  );
}
