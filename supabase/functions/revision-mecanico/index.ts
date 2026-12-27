import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function hashToken(token: string) {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function validarObservaciones(value: unknown) {
  if (!Array.isArray(value) || value.length > 80) return null;
  const allowed = new Set(["motor", "transmision", "tren_delantero", "frenos", "electricidad", "refrigeracion", "carroceria", "otros"]);
  const states = new Set(["requiere_reparacion", "recomendacion", "informativo"]);
  const clean = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const v = item as Record<string, unknown>;
    if (typeof v.sector !== "string" || !allowed.has(v.sector)) return null;
    if (typeof v.descripcion !== "string" || v.descripcion.trim().length < 2 || v.descripcion.length > 1500) return null;
    if (typeof v.estado !== "string" || !states.has(v.estado)) return null;
    clean.push({ sector: v.sector, descripcion: v.descripcion.trim(), estado: v.estado });
  }
  return clean;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return json({ error: "Servicio temporalmente no disponible" }, 503);

    const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json().catch(() => null);
    const token = typeof body?.token === "string" ? body.token : "";
    const action = typeof body?.action === "string" ? body.action : "";
    if (!/^[a-f0-9]{64}$/i.test(token)) return json({ error: "Enlace inválido" }, 400);

    const tokenHash = await hashToken(token);
    const { data: revision, error } = await db
      .from("revisiones_mecanico")
      .select("id,estado,vence_en,vehiculo_id,orden_id,taller_id,empleado_taller_id,observaciones,comentario_general,fotos,cliente_nombre,cliente_telefono,patente_ingresada,marca_ingresada,modelo_ingresado,anio_ingresado,km_ingreso,datos_cedula")
      .eq("token_hash", tokenHash)
      .maybeSingle();
    if (error) throw error;
    if (!revision) return json({ error: "El enlace no existe o ya no está disponible", estado: "invalida" }, 404);

    if (revision.estado === "pendiente" && revision.vence_en && new Date(revision.vence_en).getTime() <= Date.now()) {
      await db.from("revisiones_mecanico").update({ estado: "vencida" }).eq("id", revision.id).eq("estado", "pendiente");
      return json({ estado: "vencida", error: "Este enlace venció. Pedile al dueño del taller que genere uno nuevo." }, 410);
    }
    if (revision.estado !== "pendiente") {
      const mensaje = revision.estado === "enviada"
        ? "Esta revisión ya fue enviada. No se puede volver a modificar."
        : revision.estado === "revocada"
          ? "Este enlace fue revocado por el taller."
          : "Este enlace venció. Pedile al taller uno nuevo.";
      return json({ estado: revision.estado, error: mensaje }, 410);
    }

    if (action === "obtener") {
      const [{ data: vehiculoRegistrado, error: eVehiculo }, { data: taller, error: eTaller }, { data: empleados, error: eEmpleados }] = await Promise.all([
        revision.vehiculo_id
          ? db.from("vehiculos").select("patente,marca,modelo,anio,km").eq("id", revision.vehiculo_id).single()
          : Promise.resolve({ data: null, error: null }),
        db.from("talleres").select("nombre").eq("id", revision.taller_id).single(),
        db.from("empleados_taller").select("id,nombre,apellido,especialidad").eq("taller_id", revision.taller_id).eq("activo", true).order("nombre"),
      ]);
      if (eVehiculo || eTaller || eEmpleados) throw eVehiculo ?? eTaller ?? eEmpleados;
      const vehiculo = vehiculoRegistrado ?? {
        patente: revision.patente_ingresada,
        marca: revision.marca_ingresada,
        modelo: revision.modelo_ingresado,
        anio: revision.anio_ingresado,
        km: revision.km_ingreso,
      };
      return json({
        estado: "pendiente", vehiculo, taller: taller.nombre,
        cliente: { nombre: revision.cliente_nombre, telefono: revision.cliente_telefono },
        datos_cedula: revision.datos_cedula ?? {},
        empleados: empleados ?? [],
        empleado_asignado_id: revision.empleado_taller_id ?? null,
      });
    }

    if (action !== "enviar") return json({ error: "Acción inválida" }, 400);
    const empleadoSolicitado = Object.prototype.hasOwnProperty.call(body, "empleado_taller_id") ? body.empleado_taller_id : revision.empleado_taller_id;
    const empleadoId = typeof empleadoSolicitado === "string" && /^[0-9a-f-]{36}$/i.test(empleadoSolicitado) ? empleadoSolicitado : null;
    let mecanicoNombre = typeof body.mecanico_nombre === "string" ? body.mecanico_nombre.trim() : "";
    if (empleadoId) {
      const { data: empleado, error: empleadoError } = await db.from("empleados_taller")
        .select("id,nombre,apellido").eq("id", empleadoId).eq("taller_id", revision.taller_id).eq("activo", true).maybeSingle();
      if (empleadoError) throw empleadoError;
      if (!empleado) return json({ error: "El empleado seleccionado ya no está activo en este taller." }, 400);
      mecanicoNombre = [empleado.nombre, empleado.apellido].filter(Boolean).join(" ");
    }
    if (mecanicoNombre.length < 2 || mecanicoNombre.length > 100) return json({ error: "Seleccioná un empleado o ingresá tu nombre de trabajo" }, 400);
    const observaciones = validarObservaciones(body.observaciones);
    const comentario = typeof body.comentario_general === "string" ? body.comentario_general.trim() : "";
    if (!observaciones || comentario.length > 5000) return json({ error: "Revisá las observaciones ingresadas" }, 400);
    if (observaciones.length === 0 && comentario.length < 3) return json({ error: "Agregá al menos una observación o un comentario general" }, 400);

    const fotosInput = Array.isArray(body.fotos) ? body.fotos : [];
    if (fotosInput.length > 3) return json({ error: "Podés adjuntar hasta 3 fotos" }, 400);
    const fotos: Array<{ nombre: string; path: string; tipo: string }> = [];
    for (const foto of fotosInput) {
      if (!foto || typeof foto.nombre !== "string" || typeof foto.tipo !== "string" || typeof foto.base64 !== "string") {
        return json({ error: "Una de las fotos no es válida" }, 400);
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(foto.tipo)) return json({ error: "Formato de foto no permitido" }, 400);
      const base64 = foto.base64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
      const binary = atob(base64);
      if (binary.length > 800 * 1024) return json({ error: "La foto comprimida supera el límite permitido" }, 400);
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      const ext = foto.tipo === "image/png" ? "png" : foto.tipo === "image/webp" ? "webp" : "jpg";
      const path = `${revision.id}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await db.storage.from("revisiones-mecanico").upload(path, bytes, {
        contentType: foto.tipo, upsert: false,
      });
      if (uploadError) throw uploadError;
      fotos.push({ nombre: foto.nombre.slice(0, 120), path, tipo: foto.tipo });
    }

    // El filtro estado=pendiente hace que el envío sea de un solo uso incluso con dos peticiones simultáneas.
    const { data: updated, error: updateError } = await db
      .from("revisiones_mecanico")
      .update({
        estado: "enviada",
        mecanico_nombre: mecanicoNombre,
        empleado_taller_id: empleadoId,
        observaciones,
        comentario_general: comentario || null,
        fotos,
        enviada_en: new Date().toISOString(),
      })
      .eq("id", revision.id)
      .eq("estado", "pendiente")
      .select("id")
      .maybeSingle();

    if (updateError) throw updateError;
    if (!updated) {
      if (fotos.length) await db.storage.from("revisiones-mecanico").remove(fotos.map((f) => f.path));
      return json({ estado: "enviada", error: "La revisión ya fue enviada y quedó cerrada." }, 409);
    }
    return json({ estado: "enviada", mensaje: "Revisión enviada correctamente. El enlace quedó cerrado." });
  } catch (error) {
    console.error("revision-mecanico:", error);
    return json({ error: "No se pudo procesar la revisión. Intentá nuevamente." }, 500);
  }
});
