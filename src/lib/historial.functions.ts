import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type EvidenciaPublica = { fase: string; leyenda: string; url: string };
export type GarantiaPublicaQR = {
  id: string;
  descripcion: string;
  orden_numero: number;
  trabajo_descripcion: string;
  estado_proceso: string;
  orden_actualizada_en: string;
  aplica: boolean;
  fecha_inicio: string;
  fecha_vencimiento: string | null;
  condiciones: string;
  estado: "vigente" | "vencida" | "sin_garantia";
  evidencias: EvidenciaPublica[];
};
export type SeguimientoPublico = {
  numero: number;
  estado: string;
  actualizado_en: string;
  fecha_estimada_entrega: string | null;
  trabajos: { descripcion: string; estado: string }[];
};
export type HistorialPublico = {
  taller: { nombre: string; telefono: string | null; direccion: string | null; logoUrl: string | null };
  vehiculo: { patente: string; marca: string | null; modelo: string | null; anio: number | null; km: number | null };
  seguimiento: SeguimientoPublico | null;
  trabajos: { numero: number; fecha: string; fecha_entrega: string | null; estado: string; descripcion: string | null; km: number | null; items: string[] }[];
  garantias: GarantiaPublicaQR[];
};

// Public: the QR token only returns an explicit allowlist. Private notes, prices,
// payments, diagnostics, customer contact details and staff-only data never leave the server.
export const getHistorialPublico = createServerFn({ method: "GET" })
  .validator((d) => z.object({ token: z.string().min(16).max(64) }).parse(d))
  .handler(async ({ data }): Promise<HistorialPublico | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: res, error } = await supabaseAdmin.rpc("historial_publico", { _token: data.token });
    if (error) {
      console.error(error);
      throw new Error("No se pudo cargar el historial");
    }
    if (!res) return null;
    const r = res as unknown as {
      taller: { nombre: string; telefono: string | null; direccion: string | null; logo_path: string | null };
      vehiculo: HistorialPublico["vehiculo"];
      seguimiento: SeguimientoPublico | null;
      trabajos: HistorialPublico["trabajos"];
      garantias: Omit<GarantiaPublicaQR, "evidencias">[] & {
        evidencias: { fase: string; leyenda: string; storage_path: string }[];
      }[];
    };

    let logoUrl: string | null = null;
    if (r.taller.logo_path) {
      const { data: signed } = await supabaseAdmin.storage.from("logos").createSignedUrl(r.taller.logo_path, 60 * 60);
      logoUrl = signed?.signedUrl ?? null;
    }

    const garantias = await Promise.all((r.garantias ?? []).map(async (garantia) => {
      const evidencias = await Promise.all((garantia.evidencias ?? []).map(async (evidencia) => {
        const { data: signed } = await supabaseAdmin.storage
          .from("repair-evidence-public")
          .createSignedUrl(evidencia.storage_path, 60 * 30);
        return signed?.signedUrl ? { fase: evidencia.fase, leyenda: evidencia.leyenda, url: signed.signedUrl } : null;
      }));
      return { ...garantia, evidencias: evidencias.filter((item): item is EvidenciaPublica => item !== null) };
    }));

    return {
      taller: { nombre: r.taller.nombre, telefono: r.taller.telefono, direccion: r.taller.direccion, logoUrl },
      vehiculo: r.vehiculo,
      seguimiento: r.seguimiento ?? null,
      trabajos: r.trabajos ?? [],
      garantias,
    };
  });
