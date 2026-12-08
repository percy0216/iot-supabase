import "server-only";
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { DatosReporte, FilaReporte } from "@/lib/reporte";

// No partir palabras con guiones (los nombres largos pasan completos a la línea siguiente)
Font.registerHyphenationCallback((palabra) => [palabra]);

const AZUL = "#1e3a8a";

const s = StyleSheet.create({
  pagina: { padding: 32, paddingBottom: 48, fontSize: 9, fontFamily: "Helvetica", color: "#0f172a" },
  titulo: { fontSize: 15, fontFamily: "Helvetica-Bold", color: AZUL, marginBottom: 2 },
  subtitulo: { fontSize: 9, color: "#64748b", marginBottom: 12 },
  datos: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 4, padding: 8, marginBottom: 10 },
  datoFila: { flexDirection: "row", marginBottom: 3 },
  datoClave: { width: 95, fontFamily: "Helvetica-Bold" },
  resumen: { flexDirection: "row", gap: 8, marginBottom: 12 },
  kpi: { flex: 1, borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 4, padding: 6 },
  kpiTitulo: { fontSize: 7, color: "#64748b" },
  kpiValor: { fontSize: 16, fontFamily: "Helvetica-Bold" },
  tabla: { borderWidth: 1, borderColor: "#cbd5e1" },
  encabezado: { flexDirection: "row", backgroundColor: AZUL, color: "#ffffff", fontFamily: "Helvetica-Bold" },
  fila: { flexDirection: "row", borderTopWidth: 1, borderColor: "#e2e8f0" },
  filaPar: { backgroundColor: "#f8fafc" },
  celda: { paddingVertical: 4, paddingHorizontal: 5 },
  pie: { position: "absolute", bottom: 20, left: 32, right: 32, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: "#94a3b8" },
});

const COLUMNAS: { titulo: string; ancho: string; valor: (f: FilaReporte, i: number) => string }[] = [
  { titulo: "N°", ancho: "6%", valor: (_, i) => String(i + 1) },
  { titulo: "Fecha", ancho: "11%", valor: (f) => f.fecha.split("-").reverse().join("/") },
  { titulo: "ID bio.", ancho: "7%", valor: (f) => f.codigo ?? "-" },
  { titulo: "DNI", ancho: "11%", valor: (f) => f.dni },
  { titulo: "Apellidos y nombres", ancho: "43%", valor: (f) => `${f.apellidos}, ${f.nombres}` },
  { titulo: "Hora", ancho: "10%", valor: (f) => f.hora },
  { titulo: "Estado", ancho: "12%", valor: (f) => f.estado },
];

const COLOR_ESTADO = { "ASISTIÓ": "#15803d", FALTA: "#dc2626", PENDIENTE: "#64748b" } as const;

function Reporte({ d }: { d: DatosReporte }) {
  return (
    <Document title={`Asistencia ${d.codigoCurso}`} author="AseGurala">
      <Page size="A4" style={s.pagina}>
        <Text style={s.titulo}>REPORTE DE ASISTENCIA</Text>
        <Text style={s.subtitulo}>Universidad de Huánuco · Biométrico ZKTeco MB10-VL</Text>

        <View style={s.datos}>
          {[
            ["Curso", d.curso],
            ["Docente", d.docente],
            ["Sección / Horario", d.seccionHorario],
            ["Generado", d.generado],
          ].map(([k, v]) => (
            <View key={k} style={s.datoFila}>
              <Text style={s.datoClave}>{k}</Text>
              <Text>{v}</Text>
            </View>
          ))}
        </View>

        <View style={s.resumen}>
          <Kpi titulo="TOTAL" valor={d.resumen.total} color={AZUL} />
          <Kpi titulo="ASISTIERON" valor={d.resumen.asistieron} color={COLOR_ESTADO["ASISTIÓ"]} />
          <Kpi titulo="FALTAS / PENDIENTES" valor={d.resumen.faltaron} color={COLOR_ESTADO.FALTA} />
        </View>

        <View style={s.tabla}>
          <View style={s.encabezado} fixed>
            {COLUMNAS.map((c) => (
              <Text key={c.titulo} style={[s.celda, { width: c.ancho }]}>
                {c.titulo}
              </Text>
            ))}
          </View>
          {d.filas.map((f, i) => (
            <View key={`${f.fecha}-${f.dni}`} style={i % 2 ? [s.fila, s.filaPar] : s.fila} wrap={false}>
              {COLUMNAS.map((c) => (
                <Text
                  key={c.titulo}
                  style={
                    c.titulo === "Estado"
                      ? [s.celda, { width: c.ancho, color: COLOR_ESTADO[f.estado], fontFamily: "Helvetica-Bold" }]
                      : [s.celda, { width: c.ancho }]
                  }
                >
                  {c.valor(f, i)}
                </Text>
              ))}
            </View>
          ))}
        </View>

        <View style={s.pie} fixed>
          <Text>AseGurala · Control de asistencia</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

function Kpi({ titulo, valor, color }: { titulo: string; valor: number; color: string }) {
  return (
    <View style={s.kpi}>
      <Text style={s.kpiTitulo}>{titulo}</Text>
      <Text style={[s.kpiValor, { color }]}>{valor}</Text>
    </View>
  );
}

export function generarPdf(d: DatosReporte): Promise<Buffer> {
  return renderToBuffer(<Reporte d={d} />);
}
