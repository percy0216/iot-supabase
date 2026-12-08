import "server-only";
import ExcelJS from "exceljs";
import type { DatosReporte } from "@/lib/reporte";

export async function generarExcel(d: DatosReporte): Promise<ArrayBuffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = "AseGurala";
  const hoja = libro.addWorksheet("Asistencia", { views: [{ state: "frozen", ySplit: 7 }] });
  hoja.columns = [{ width: 6 }, { width: 12 }, { width: 12 }, { width: 13 }, { width: 30 }, { width: 28 }, { width: 12 }, { width: 14 }];

  hoja.mergeCells("A1:H1");
  hoja.getCell("A1").value = "REPORTE DE ASISTENCIA - BIOMÉTRICO ZKTeco MB10-VL";
  hoja.getCell("A1").font = { bold: true, size: 14, color: { argb: "FF1E3A8A" } };

  const cabecera: [string, string][] = [
    ["Curso", d.curso],
    ["Docente", d.docente],
    ["Sección / Horario", d.seccionHorario],
    ["Generado", d.generado],
  ];
  cabecera.forEach(([k, v], i) => {
    const fila = hoja.getRow(2 + i);
    fila.getCell(1).value = k;
    fila.getCell(1).font = { bold: true };
    hoja.mergeCells(2 + i, 1, 2 + i, 2);
    fila.getCell(3).value = v;
    hoja.mergeCells(2 + i, 3, 2 + i, 8);
  });

  const encabezado = hoja.getRow(7);
  encabezado.values = ["N°", "Fecha", "ID bio.", "DNI", "Apellidos", "Nombres", "Estado", "Hora marcación"];
  encabezado.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    c.alignment = { horizontal: "center" };
  });

  d.filas.forEach((f, i) => {
    const fila = hoja.addRow([i + 1, f.fecha, f.codigo ?? "-", f.dni, f.apellidos, f.nombres, f.estado, f.hora]);
    const color = f.estado === "ASISTIÓ" ? "FF15803D" : f.estado === "FALTA" ? "FFDC2626" : "FF64748B";
    fila.getCell(7).font = { bold: true, color: { argb: color } };
  });

  hoja.addRow([]);
  hoja.addRow(["", "Total", d.resumen.total, "", "Asistieron", d.resumen.asistieron, "Faltaron", d.resumen.faltaron]).font = {
    bold: true,
  };

  return (await libro.xlsx.writeBuffer()) as ArrayBuffer;
}
