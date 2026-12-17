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
      .select("id,estado,vence_en,vehiculo_id,orden_id,taller_id,observaciones,comentario_general,fotos,patente_ingresada,marca_ingresada,modelo_ingresado,anio_ingresado,km_ingreso,datos_cedula")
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
      const [vehiculoResult, tallerResult] = await Promise.all([
        revision.vehiculo_id
          ? db.from("vehiculos").select("patente,marca,modelo,anio,km").eq("id", revision.vehiculo_id).single()
          : Promise.resolve({ data: null, error: null }),
        db.from("talleres").select("nombre").eq("id", revision.taller_id).single(),
      ]);
      if (vehiculoResult.error || tallerResult.error) throw vehiculoResult.error ?? tallerResult.error;
      return json({
        estado: "pendiente",
        vehiculo: vehiculoResult.data,
        datos_vehiculo: {
          patente: revision.patente_ingresada ?? vehiculoResult.data?.patente ?? "",
          marca: revision.marca_ingresada ?? vehiculoResult.data?.marca ?? "",
          modelo: revision.modelo_ingresado ?? vehiculoResult.data?.modelo ?? "",
          anio: revision.anio_ingresado ?? vehiculoResult.data?.anio ?? "",
          km: revision.km_ingreso ?? vehiculoResult.data?.km ?? "",
          datos_cedula: revision.datos_cedula ?? {},
        },
        taller: tallerResult.data.nombre,
      });
    }

    if (action !== "enviar") return json({ error: "Acción inválida" }, 400);
    const mecanicoNombre = typeof body.mecanico_nombre === "string" ? body.mecanico_nombre.trim() : "";
    if (mecanicoNombre.length < 2 || mecanicoNombre.length > 100) return json({ error: "Ingresá tu nombre o identificación de trabajo" }, 400);
    const observaciones = validarObservaciones(body.observaciones);
    const comentario = typeof body.comentario_general === "string" ? body.comentario_general.trim() : "";
    if (!observaciones || comentario.length > 5000) return json({ error: "Revisá las observaciones ingresadas" }, 400);

    const datosVehiculo = body?.datos_vehiculo && typeof body.datos_vehiculo === "object"
      ? body.datos_vehiculo as Record<string, unknown>
      : {};
    const textoSeguro = (key: string, max: number) =>
      typeof datosVehiculo[key] === "string" ? (datosVehiculo[key] as string).trim().slice(0, max) : "";
    const patente = textoSeguro("patente", 12).toUpperCase().replace(/[^A-Z0-9-]/g, "");
    const marca = textoSeguro("marca", 80);
    const modelo = textoSeguro("modelo", 100);
    const anioRaw = datosVehiculo.anio === "" || datosVehiculo.anio == null ? null : Number(datosVehiculo.anio);
    const kmRaw = datosVehiculo.km === "" || datosVehiculo.km == null ? null : Number(datosVehiculo.km);
    if (patente && !/^[A-Z0-9-]{5,12}$/.test(patente)) return json({ error: "Revisá la patente ingresada." }, 400);
    if (anioRaw !== null && (!Number.isInteger(anioRaw) || anioRaw < 1900 || anioRaw > 2100)) return json({ error: "El año del vehículo no es válido." }, 400);
    if (kmRaw !== null && (!Number.isFinite(kmRaw) || kmRaw < 0 || kmRaw > 9999999)) return json({ error: "El kilometraje no es válido." }, 400);
    const cedula = datosVehiculo.datos_cedula && typeof datosVehiculo.datos_cedula === "object"
      ? Object.fromEntries(Object.entries(datosVehiculo.datos_cedula as Record<string, unknown>)
          .filter(([, value]) => typeof value === "string")
          .slice(0, 12)
          .map(([key, value]) => [key.slice(0, 40), String(value).trim().slice(0, 160)]))
      : {};

    const fotosInput = Array.isArray(body.fotos) ? body.fotos : [];
    if (fotosInput.length > 3) return json({ error: "Podés adjuntar hasta 3 fotos: tablero, patente y cédula." }, 400);
    if (observaciones.length === 0 && comentario.length < 3 && !patente && kmRaw === null && fotosInput.length === 0) {
      return json({ error: "Completá al menos un dato, una observación o adjuntá una foto." }, 400);
    }
    const fotos: Array<{ nombre: string; path: string; tipo: string; categoria: string }> = [];
    for (const foto of fotosInput) {
      if (!foto || typeof foto.nombre !== "string" || typeof foto.tipo !== "string" || typeof foto.base64 !== "string") {
        return json({ error: "Una de las fotos no es válida" }, 400);
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(foto.tipo)) return json({ error: "Formato de foto no permitido" }, 400);
      const categoria = typeof foto.categoria === "string" && ["tablero", "patente", "cedula", "general"].includes(foto.categoria)
        ? foto.categoria
        : "general";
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
      fotos.push({ nombre: foto.nombre.slice(0, 120), path, tipo: foto.tipo, categoria });
    }

    // El filtro estado=pendiente hace que el envío sea de un solo uso incluso con dos peticiones simultáneas.
    const { data: updated, error: updateError } = await db
      .from("revisiones_mecanico")
      .update({
        estado: "enviada",
        mecanico_nombre: mecanicoNombre,
        observaciones,
        comentario_general: comentario || null,
        fotos,
        patente_ingresada: patente || null,
        marca_ingresada: marca || null,
        modelo_ingresado: modelo || null,
        anio_ingresado: anioRaw,
        km_ingreso: kmRaw,
        datos_cedula: cedula,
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
