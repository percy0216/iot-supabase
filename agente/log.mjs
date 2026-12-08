const hora = () => new Date().toLocaleTimeString("es-PE", { timeZone: "America/Lima", hour12: false });

export const log = {
  info: (m) => console.log(`[${hora()}]    ${m}`),
  ok: (m) => console.log(`[${hora()}] ✔  ${m}`),
  warn: (m) => console.warn(`[${hora()}] !  ${m}`),
  error: (m) => console.error(`[${hora()}] ✖  ${m}`),
};
