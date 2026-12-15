import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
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
  vehiculo: { patente: string; marca: string | null; modelo: string | null; anio: number | null; km: number | null; motor: string | null; tipo: string | null; uso: string | null; fotoUrl: string | null };
  seguimiento: SeguimientoPublico | null;
  trabajos: { numero: number; fecha: string; fecha_entrega: string | null; estado: string; descripcion: string | null; km: number | null; items: string[] }[];
  garantias: GarantiaPublicaQR[];
};

// Public: the QR token only returns an explicit allowlist. Private notes, prices,
// payments, diagnostics, customer contact details and staff-only data never leave the server.
export const getHistorialPublico = createServerFn({ method: "GET" })
  .validator((data: { token: string }) => data)
  .handler(async ({ data }): Promise<HistorialPublico | null> => {
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("No está configurado el acceso público a Supabase.");

    const publicClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: result, error } = await publicClient.functions.invoke("historial-publico", {
      body: { token: data.token },
    });
    if (error) {
      console.error("getHistorialPublico:", error.message);
      throw new Error("No se pudo cargar el historial del vehículo.");
    }
    return (result ?? null) as HistorialPublico | null;
  });
