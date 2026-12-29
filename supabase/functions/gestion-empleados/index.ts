/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase admin list/query payloads are dynamically shaped and validated at runtime. */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

type Branch = { id: string; nombre: string };
type AdminContext = { empresaId: string; branches: Branch[]; allBranchIds: string[]; isOwner: boolean };
type Role = "propietario" | "encargado" | "empleado";

async function listUsers(admin: ReturnType<typeof createClient>) {
  const users: any[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...(data.users ?? []));
    if ((data.users ?? []).length < 1000) break;
  }
  return users;
}

async function updateMemberAccess(
  admin: ReturnType<typeof createClient>,
  empresaId: string,
  userId: string,
  branchIds: string[],
  role: Role,
  fullAccess: boolean,
) {
  const effectiveRole: Role = role === "propietario" ? "propietario" : fullAccess ? "encargado" : "empleado";
  const accessComplete = effectiveRole !== "empleado";

  const { error: memberError } = await admin.from("empresa_miembros").upsert(
    { empresa_id: empresaId, user_id: userId, rol: effectiveRole },
    { onConflict: "empresa_id,user_id" },
  );
  if (memberError) throw memberError;

  const { error: deleteAccessError } = await admin
    .from("empresa_sucursal_accesos")
    .delete()
    .eq("empresa_id", empresaId)
    .eq("user_id", userId);
  if (deleteAccessError) throw deleteAccessError;

  const accessRows = branchIds.map((tallerId) => ({
    empresa_id: empresaId,
    taller_id: tallerId,
    user_id: userId,
    puede_administrar: accessComplete,
  }));
  if (accessRows.length) {
    const { error } = await admin.from("empresa_sucursal_accesos").insert(accessRows);
    if (error) throw error;
  }

  const { data: branches, error: branchesError } = await admin
    .from("talleres")
    .select("id")
    .eq("empresa_id", empresaId);
  if (branchesError) throw branchesError;
  const allBranchIds = (branches ?? []).map((branch: { id: string }) => branch.id);

  if (allBranchIds.length) {
    const { error } = await admin
      .from("user_roles")
      .delete()
      .eq("user_id", userId)
      .in("taller_id", allBranchIds);
    if (error) throw error;
  }

  const roleRows = branchIds.map((tallerId) => ({
    user_id: userId,
    taller_id: tallerId,
    role: accessComplete ? "dueno" : "mecanico",
  }));
  if (roleRows.length) {
    const { error } = await admin.from("user_roles").insert(roleRows);
    if (error) throw error;
  }

  const { data: profile, error: profileError } = await admin
    .from("perfiles_usuarios")
    .select("user_id,taller_id,taller_activo_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (profileError) throw profileError;

  if (!profile) {
    const firstBranch = branchIds[0];
    if (!firstBranch) throw new Error("No hay una sucursal asignada al integrante.");
    const { error } = await admin.from("perfiles_usuarios").insert({
      user_id: userId,
      taller_id: firstBranch,
      taller_activo_id: firstBranch,
    });
    if (error) throw error;
  } else if (!branchIds.includes(profile.taller_activo_id ?? "")) {
    const { error } = await admin
      .from("perfiles_usuarios")
      .update({ taller_activo_id: branchIds[0] })
      .eq("user_id", userId);
    if (error) throw error;
  }
}

async function getAdminContext(admin: ReturnType<typeof createClient>, userId: string): Promise<AdminContext> {
  const { data: profile, error: profileError } = await admin
    .from("perfiles_usuarios")
    .select("taller_id,taller_activo_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (profileError) throw profileError;
  const activeBranch = profile?.taller_activo_id || profile?.taller_id;
  if (!activeBranch) throw new Error("La cuenta no tiene una sucursal activa.");

  const { data: workshop, error: workshopError } = await admin
    .from("talleres")
    .select("id,empresa_id,activa")
    .eq("id", activeBranch)
    .single();
  if (workshopError) throw workshopError;
  if (workshop.activa === false) throw new Error("La sucursal seleccionada está archivada o inactiva.");
  if (!workshop.empresa_id) throw new Error("El taller todavía no tiene una empresa asociada.");

  const { data: membership, error: membershipError } = await admin
    .from("empresa_miembros")
    .select("rol")
    .eq("empresa_id", workshop.empresa_id)
    .eq("user_id", userId)
    .maybeSingle();
  if (membershipError) throw membershipError;
  if (!membership || !["propietario", "encargado"].includes(membership.rol)) {
    throw new Error("Sólo un propietario o encargado con acceso completo puede administrar integrantes.");
  }

  if (membership.rol === "encargado") {
    const { data: access, error: accessError } = await admin
      .from("empresa_sucursal_accesos")
      .select("puede_administrar")
      .eq("empresa_id", workshop.empresa_id)
      .eq("taller_id", activeBranch)
      .eq("user_id", userId)
      .maybeSingle();
    if (accessError) throw accessError;
    if (!access?.puede_administrar) {
      throw new Error("No tenés permisos de administración en la sucursal activa.");
    }
  }

  const { data: branches, error: branchesError } = await admin
    .from("talleres")
    .select("id,nombre,activa")
    .eq("empresa_id", workshop.empresa_id)
    .order("nombre");
  if (branchesError) throw branchesError;

  const allBranches = branches ?? [];
  return {
    empresaId: workshop.empresa_id as string,
    branches: allBranches
      .filter((branch: { activa: boolean | null }) => branch.activa !== false)
      .map((branch: { id: string; nombre: string }) => ({ id: branch.id, nombre: branch.nombre })),
    allBranchIds: allBranches.map((branch: { id: string }) => branch.id),
    isOwner: membership.rol === "propietario",
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return json({ error: "Servicio de administración no configurado" }, 503);

    const authorization = req.headers.get("Authorization") ?? "";
    const token = authorization.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sesión no válida" }, 401);

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Sesión vencida. Volvé a ingresar." }, 401);

    const context = await getAdminContext(admin, authData.user.id);
    const body = await req.json().catch(() => ({}));
    const action = typeof body?.action === "string" ? body.action : "listar";
    const branchIdsAll = context.branches.map((branch) => branch.id);

    if (action === "listar") {
      const [{ data: members, error: membersError }, { data: accesses, error: accessesError }, users] =
        await Promise.all([
          admin.from("empresa_miembros").select("user_id,rol,creado_en").eq("empresa_id", context.empresaId),
          admin.from("empresa_sucursal_accesos").select("user_id,taller_id,puede_administrar").eq("empresa_id", context.empresaId),
          listUsers(admin),
        ]);
      if (membersError) throw membersError;
      if (accessesError) throw accessesError;

      const userMap = new Map(users.map((user: any) => [user.id, user]));
      const branchMap = new Map(context.branches.map((branch) => [branch.id, branch.nombre]));
      const accessMap = new Map<string, any[]>();
      for (const access of accesses ?? []) {
        if (!branchMap.has(access.taller_id)) continue;
        const current = accessMap.get(access.user_id) ?? [];
        current.push(access);
        accessMap.set(access.user_id, current);
      }
      const result = (members ?? []).map((member: any) => {
        const user = userMap.get(member.user_id) as any;
        const branchAccess = member.rol === "propietario"
          ? context.branches.map((branch) => ({
              taller_id: branch.id,
              nombre: branch.nombre,
              puede_administrar: true,
            }))
          : (accessMap.get(member.user_id) ?? []).map((access: any) => ({
              taller_id: access.taller_id,
              nombre: branchMap.get(access.taller_id) ?? "Sucursal",
              puede_administrar: Boolean(access.puede_administrar),
            }));
        return {
          user_id: member.user_id,
          email: user?.email ?? "Correo no disponible",
          invitacion_pendiente: !user?.email_confirmed_at,
          nombre: user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? "",
          rol: member.rol as Role,
          acceso_completo: member.rol === "propietario" || (branchAccess.length > 0 && branchAccess.every((x) => x.puede_administrar)),
          sucursales: branchAccess,
          creado_en: member.creado_en ?? null,
        };
      });
      return json({
        members: result,
        sucursales: context.branches,
        puede_crear_propietarios: context.isOwner,
      });
    }

    if (action === "invitar") {
      const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
      const nombre = typeof body?.nombre === "string" ? body.nombre.trim() : "";
      const requestedRole = body?.rol === "propietario" ? "propietario" : "empleado";
      if (requestedRole === "propietario" && !context.isOwner) {
        return json({ error: "Sólo un propietario puede agregar a otro propietario." }, 403);
      }
      const fullAccess = requestedRole === "propietario" || body?.acceso_completo === true;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Ingresá un correo electrónico válido." }, 400);
      if (nombre.length < 2 || nombre.length > 100) return json({ error: "Ingresá un nombre de al menos 2 caracteres." }, 400);

      const requestedIds = requestedRole === "propietario"
        ? branchIdsAll
        : Array.isArray(body?.sucursales) ? body.sucursales.filter((id: unknown) => typeof id === "string") : [];
      const branchIds = [...new Set(requestedIds)];
      if (!branchIds.length) return json({ error: "Seleccioná al menos una sucursal." }, 400);
      if (branchIds.some((id) => !branchIdsAll.includes(id))) return json({ error: "Una de las sucursales no pertenece a esta empresa." }, 403);

      const users = await listUsers(admin);
      let target = users.find((user: any) => (user.email ?? "").toLowerCase() === email);
      let invitationSent = false;
      if (!target) {
        const origin = req.headers.get("origin");
        let redirectTo: string | undefined;
        if (origin) {
          try {
            const parsedOrigin = new URL(origin);
            if (parsedOrigin.protocol === "https:" && (parsedOrigin.hostname.endsWith(".vercel.app") || parsedOrigin.hostname.endsWith(".netlify.app"))) {
              // El invitado debe elegir su propia contraseña al aceptar la invitación.
              redirectTo = parsedOrigin.origin + "/auth/restablecer";
            }
          } catch {
            // Ignore malformed origins and use the Supabase project's configured Site URL.
          }
        }
        const inviteOptions: { data: { full_name: string }; redirectTo?: string } = {
          data: { full_name: nombre },
        };
        if (redirectTo) inviteOptions.redirectTo = redirectTo;
        const { data, error } = await admin.auth.admin.inviteUserByEmail(email, inviteOptions);
        if (error) throw error;
        target = data.user;
        invitationSent = true;
      }
      if (!target?.id) throw new Error("No se pudo crear o localizar la cuenta invitada.");

      await updateMemberAccess(
        admin,
        context.empresaId,
        target.id,
        branchIds,
        requestedRole,
        fullAccess,
      );
      return json({
        ok: true,
        invitation_sent: invitationSent,
        message: invitationSent ? "Invitación enviada por correo." : "Acceso actualizado para la cuenta existente.",
      });
    }

    if (action === "actualizar") {
      const userId = typeof body?.user_id === "string" ? body.user_id : "";
      if (!userId || userId === authData.user.id) return json({ error: "No podés modificar tu propio acceso desde esta pantalla." }, 400);
      const { data: member, error: memberError } = await admin
        .from("empresa_miembros")
        .select("rol")
        .eq("empresa_id", context.empresaId)
        .eq("user_id", userId)
        .maybeSingle();
      if (memberError) throw memberError;
      if (!member) return json({ error: "El integrante ya no pertenece a esta empresa." }, 404);
      const requestedRole: Role = body?.rol === "propietario" ? "propietario" : "empleado";
      if ((member.rol === "propietario" || requestedRole === "propietario") && !context.isOwner) {
        return json({ error: "Sólo un propietario puede modificar los accesos de otro propietario o promover a alguien." }, 403);
      }
      if (member.rol === "propietario" && requestedRole !== "propietario") {
        const { data: owners, error } = await admin.from("empresa_miembros")
          .select("user_id").eq("empresa_id", context.empresaId).eq("rol", "propietario");
        if (error) throw error;
        if ((owners ?? []).length <= 1) return json({ error: "La empresa debe conservar al menos un propietario." }, 400);
      }

      const requestedBranchIds = requestedRole === "propietario"
        ? branchIdsAll
        : Array.isArray(body?.sucursales)
          ? [...new Set(body.sucursales.filter((id: unknown) => typeof id === "string"))]
          : [];
      if (!requestedBranchIds.length || requestedBranchIds.some((id) => !branchIdsAll.includes(id))) {
        return json({ error: "Seleccioná sucursales válidas para este integrante." }, 400);
      }
      await updateMemberAccess(
        admin,
        context.empresaId,
        userId,
        requestedBranchIds,
        requestedRole,
        body?.acceso_completo === true,
      );
      return json({ ok: true, message: "Permisos actualizados." });
    }

    if (action === "reenviar_acceso") {
      const userId = typeof body?.user_id === "string" ? body.user_id : "";
      if (!userId || userId === authData.user.id) return json({ error: "No podés reenviarte el acceso a vos mismo." }, 400);
      const { data: member, error: memberError } = await admin.from("empresa_miembros")
        .select("user_id").eq("empresa_id", context.empresaId).eq("user_id", userId).maybeSingle();
      if (memberError) throw memberError;
      if (!member) return json({ error: "El integrante ya no pertenece a esta empresa." }, 404);
      const { data: targetMember, error: targetMemberError } = await admin.from("empresa_miembros")
        .select("rol").eq("empresa_id", context.empresaId).eq("user_id", userId).single();
      if (targetMemberError) throw targetMemberError;
      if (targetMember.rol === "propietario" && !context.isOwner) {
        return json({ error: "Sólo otro propietario puede reenviar el acceso de un propietario." }, 403);
      }
      const { data: invited, error: invitedError } = await admin.auth.admin.getUserById(userId);
      if (invitedError) throw invitedError;
      const email = invited.user?.email;
      if (!email) return json({ error: "La cuenta no tiene un correo electrónico válido." }, 400);
      const origin = req.headers.get("origin");
      let redirectTo: string | undefined;
      if (origin) {
        try {
          const parsedOrigin = new URL(origin);
          if (parsedOrigin.protocol === "https:" && (parsedOrigin.hostname.endsWith(".vercel.app") || parsedOrigin.hostname.endsWith(".netlify.app"))) {
            redirectTo = parsedOrigin.origin + "/auth/restablecer";
          }
        } catch {
          // Use the Supabase project's configured Site URL for malformed origins.
        }
      }
      const { error } = await admin.auth.resetPasswordForEmail(email, redirectTo ? { redirectTo } : undefined);
      if (error) throw error;
      return json({ ok: true, message: "Enviamos un correo para que pueda crear o restablecer su contraseña." });
    }

    if (action === "quitar") {
      const userId = typeof body?.user_id === "string" ? body.user_id : "";
      if (!userId || userId === authData.user.id) return json({ error: "No podés quitar tu propio acceso." }, 400);
      const { data: member, error: memberError } = await admin
        .from("empresa_miembros")
        .select("rol")
        .eq("empresa_id", context.empresaId)
        .eq("user_id", userId)
        .maybeSingle();
      if (memberError) throw memberError;
      if (!member) return json({ error: "El integrante ya no pertenece a esta empresa." }, 404);
      if (member.rol === "propietario") {
        if (!context.isOwner) return json({ error: "Sólo otro propietario puede quitar a un propietario." }, 403);
        const { data: owners, error } = await admin
          .from("empresa_miembros")
          .select("user_id")
          .eq("empresa_id", context.empresaId)
          .eq("rol", "propietario");
        if (error) throw error;
        if ((owners ?? []).length <= 1) return json({ error: "La empresa debe conservar al menos un propietario." }, 400);
      }

      const { error: rolesError } = await admin.from("user_roles").delete().eq("user_id", userId).in("taller_id", context.allBranchIds);
      if (rolesError) throw rolesError;
      const { error: accessError } = await admin.from("empresa_sucursal_accesos").delete().eq("empresa_id", context.empresaId).eq("user_id", userId);
      if (accessError) throw accessError;
      const { error: deleteMemberError } = await admin.from("empresa_miembros").delete().eq("empresa_id", context.empresaId).eq("user_id", userId);
      if (deleteMemberError) throw deleteMemberError;

      const { data: remaining, error: remainingError } = await admin
        .from("empresa_miembros")
        .select("empresa_id,rol")
        .eq("user_id", userId);
      if (remainingError) throw remainingError;

      if (!remaining?.length) {
        const { error } = await admin.from("perfiles_usuarios").delete().eq("user_id", userId);
        if (error) throw error;
      } else {
        const { data: otherBranches, error: otherBranchesError } = await admin
          .from("talleres")
          .select("id,empresa_id")
          .in("empresa_id", remaining.map((x: any) => x.empresa_id))
          .eq("activa", true);
        if (otherBranchesError) throw otherBranchesError;
        const { data: otherAccess, error: otherAccessError } = await admin
          .from("empresa_sucursal_accesos")
          .select("taller_id")
          .eq("user_id", userId);
        if (otherAccessError) throw otherAccessError;
        let activeAccessIds: string[] = [];
        if ((otherAccess ?? []).length) {
          const { data: activeAccessBranches, error: activeAccessError } = await admin
            .from("talleres")
            .select("id")
            .in("id", (otherAccess ?? []).map((access: { taller_id: string }) => access.taller_id))
            .eq("activa", true);
          if (activeAccessError) throw activeAccessError;
          activeAccessIds = (activeAccessBranches ?? []).map((branch: { id: string }) => branch.id);
        }
        const ownerCompanies = new Set(remaining.filter((x: any) => x.rol === "propietario").map((x: any) => x.empresa_id));
        const fallback = (otherBranches ?? []).find((branch: any) => ownerCompanies.has(branch.empresa_id))?.id
          ?? activeAccessIds[0];
        if (fallback) {
          const { error } = await admin.from("perfiles_usuarios").update({ taller_activo_id: fallback }).eq("user_id", userId);
          if (error) throw error;
        }
      }
      return json({ ok: true, message: "Acceso revocado. La cuenta de usuario se conservó." });
    }

    return json({ error: "Acción no reconocida." }, 400);
  } catch (error) {
    console.error("gestion-empleados:", error);
    const message = error instanceof Error ? error.message : "No se pudo administrar el equipo.";
    return json({ error: message }, 400);
  }
});