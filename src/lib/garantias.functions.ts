import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

const solicitudSchema = z.object({
  token: z.string().min(16).max(64),
  certificadoId: z.string().uuid(),
  descripcion: z.string().trim().min(15).max(3000),
});

export const solicitarRevisionGarantia = createServerFn({ method: "POST" })
  .validator((input) => solicitudSchema.parse(input))
  .handler(async ({ data }): Promise<{ id: string }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const rpc = supabaseAdmin.rpc as unknown as (
      functionName: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: string | null; error: { message: string } | null }>;
    const { data: id, error } = await rpc("solicitar_revision_garantia", {
      _token: data.token,
      _certificado_id: data.certificadoId,
      _descripcion: data.descripcion,
    });
    if (error) throw new Error(error.message || "No se pudo enviar la solicitud");
    if (!id) throw new Error("No se recibió la confirmación de la solicitud");
    return { id };
  });
