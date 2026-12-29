import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type MiTaller = {
  id: string;
  nombre: string;
  telefono: string | null;
  direccion: string | null;
  logoUrl: string | null;
  rol: "dueno" | "mecanico" | null;
  email: string | null;
};

// Supports both the legacy single-workshop schema and the new multi-branch
// schema while database migrations are being rolled out.
export const miTallerQuery = queryOptions({
  queryKey: ["mi-taller"],
  queryFn: async (): Promise<MiTaller | null> => {
    const { data: auth } = await supabase.auth.getUser();
    const user = auth.user;
    if (!user) return null;

    let perfil: { taller_id: string; taller_activo_id?: string | null } | null = null;
    const modernProfile = await supabase
      .from("perfiles_usuarios")
      .select("taller_id, taller_activo_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (modernProfile.error) {
      const message = modernProfile.error.message.toLowerCase();
      const missingActiveBranchColumn =
        modernProfile.error.code === "42703" ||
        message.includes("taller_activo_id") &&
          (message.includes("does not exist") ||
            message.includes("schema cache") ||
            message.includes("could not find"));

      if (!missingActiveBranchColumn) throw modernProfile.error;

      // Older production databases do not have multi-branch migrations yet.
      // Fall back to the user's original workshop instead of crashing the
      // entire authenticated panel.
      const legacyProfile = await supabase
        .from("perfiles_usuarios")
        .select("taller_id")
        .eq("user_id", user.id)
        .maybeSingle();
      if (legacyProfile.error) throw legacyProfile.error;
      perfil = legacyProfile.data;
    } else {
      perfil = modernProfile.data;
    }

    if (!perfil) return null;
    const tallerId = perfil.taller_activo_id || perfil.taller_id;
    const [{ data: taller, error: tallerError }, { data: roles, error: rolesError }] =
      await Promise.all([
        supabase.from("talleres").select("*").eq("id", tallerId).single(),
        supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id)
          .eq("taller_id", tallerId),
      ]);

    if (tallerError) throw tallerError;
    if (rolesError) throw rolesError;

    let logoUrl: string | null = null;
    if (typeof taller.logo_url === "string" && taller.logo_url.trim()) {
      if (/^https?:\/\//i.test(taller.logo_url)) {
        logoUrl = taller.logo_url;
      } else {
        const { data: signed } = await supabase.storage
          .from("logos")
          .createSignedUrl(taller.logo_url, 60 * 60 * 24);
        logoUrl = signed?.signedUrl ?? null;
      }
    }

    const rol = roles?.some((r) => r.role === "dueno")
      ? "dueno"
      : roles?.[0]?.role ?? null;

    return {
      id: taller.id,
      nombre: taller.nombre,
      telefono: taller.telefono,
      direccion: taller.direccion,
      logoUrl,
      rol,
      email: user.email ?? null,
    };
  },
});
