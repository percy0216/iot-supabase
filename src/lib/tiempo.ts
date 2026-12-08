export const ZONA = "America/Lima";

export const DIAS: Record<number, string> = {
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sábado",
  7: "Domingo",
};

function partes(fecha: Date) {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(fecha);
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return { y: get("year"), m: get("month"), d: get("day"), wd: get("weekday"), h: get("hour"), mi: get("minute"), s: get("second") };
}

/** Fecha y hora actuales en Lima. */
export function ahoraLima(base = new Date()) {
  const { y, m, d, wd, h, mi, s } = partes(base);
  const isoDow = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(wd) + 1;
  return { fecha: `${y}-${m}-${d}`, hora: `${h}:${mi}:${s}`, diaSemana: isoDow };
}

/** "HH:MM:SS" en hora de Lima a partir de un timestamptz ISO. */
export function horaLima(iso: string | null | undefined): string {
  if (!iso) return "-";
  const { h, mi, s } = partes(new Date(iso));
  return `${h}:${mi}:${s}`;
}

/** "DD/MM/YYYY HH:MM" en hora de Lima. */
export function fechaHoraLima(iso: string | null | undefined): string {
  if (!iso) return "-";
  const { y, m, d, h, mi } = partes(new Date(iso));
  return `${d}/${m}/${y} ${h}:${mi}`;
}

/** "HH:MM[:SS]" -> minutos desde medianoche. */
export function aMinutos(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
