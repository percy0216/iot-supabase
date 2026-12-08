import type { NextRequest } from "next/server";
import { autorizarKiosco, noAutorizado } from "@/lib/kiosco";
import { crearClienteServicio } from "@/lib/supabase/admin";
import { obtenerReporte } from "@/lib/reporte";
import { generarPdf } from "@/lib/reporte-pdf";
import { generarExcel } from "@/lib/reporte-excel";
import { ahoraLima } from "@/lib/tiempo";

/**
 * Reporte de asistencia.
 * ?sesion_id= | ?horario_id=   (ver obtenerReporte)
 * ?formato=pdf (por defecto) | xlsx
 */
export async function GET(request: NextRequest) {
  if (!(await autorizarKiosco())) return noAutorizado();

  const params = request.nextUrl.searchParams;
  const r = await obtenerReporte(
    crearClienteServicio(),
    Number(params.get("sesion_id")) || null,
    Number(params.get("horario_id")) || null,
  );
  if (!r.ok) return Response.json({ ok: false, mensaje: r.mensaje }, { status: r.status });

  const excel = params.get("formato") === "xlsx";
  const nombre = `Asistencia_${r.datos.codigoCurso}_${ahoraLima().fecha}.${excel ? "xlsx" : "pdf"}`;
  const cuerpo = excel ? await generarExcel(r.datos) : new Uint8Array(await generarPdf(r.datos));

  return new Response(cuerpo, {
    headers: {
      "Content-Type": excel ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf",
      // PDF se abre en el navegador (para imprimir); Excel se descarga
      "Content-Disposition": `${excel ? "attachment" : "inline"}; filename="${nombre}"`,
      "Cache-Control": "no-store",
    },
  });
}
