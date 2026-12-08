export type EstadoAsistencia = "asistio" | "falta";

export interface AlumnoAsistencia {
  id: number;
  dni: string;
  codigo: string | null;
  nombres: string;
  apellidos: string;
  estado: EstadoAsistencia;
  hora_marcacion: string | null;
  hora_formateada: string;
}

export interface ListaAsistencia {
  resumen: { total: number; asistieron: number; faltaron: number };
  alumnos: AlumnoAsistencia[];
}

export interface HorarioDocente {
  id: number;
  curso_id: number;
  codigo: string;
  nombre: string;
  seccion: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
  es_hoy: boolean;
  puede_iniciar: boolean;
  sesion_id: number | null;
  sesion_estado: "iniciada" | "finalizada" | null;
}

export interface EstadoDispositivo {
  agente_en_linea: boolean;
  arduino_ok: boolean;
  biometrico_ok: boolean;
  mensaje: string;
}

export interface ComandoHardware {
  comando: "INICIAR_CLASE" | "FINALIZAR_CLASE";
  estado: "pendiente" | "en_proceso" | "ok" | "error";
  respuesta: string | null;
}

export interface DetalleSesion extends ListaAsistencia {
  sesion: {
    id: number;
    horario_id: number;
    fecha: string;
    estado: "iniciada" | "finalizada";
    hora_inicio_real: string | null;
    hora_fin_real: string | null;
  };
  comando: ComandoHardware | null;
  dispositivo: EstadoDispositivo;
}
