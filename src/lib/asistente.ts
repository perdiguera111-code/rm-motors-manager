import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function obtenerNombreAsistente(nombreTaller: string) {
  const palabras = nombreTaller.trim().split(/\s+/).filter(Boolean);
  const marca = palabras[0]?.includes("&")
    ? palabras[0].toUpperCase()
    : palabras.slice(0, 2).map((palabra) => palabra[0]).join("").toUpperCase();
  return `${marca || "Taller"} Asistente`;
}

export type NivelAlerta = "urgente" | "aviso" | "info";
export type AlertaAsistente = {
  id: string;
  regla: string;
  titulo: string;
  detalle: string;
  nivel: NivelAlerta;
  destino: "/panel/ordenes" | "/panel/clientes" | "/panel/stock" | "/panel/turnos" | "/panel/garantias" | "/panel/ia";
};

type Cliente = { id: string; nombre: string; created_at: string };
type Vehiculo = { id: string; patente: string; marca: string | null; modelo: string | null; cliente_id: string | null };
type Orden = {
  id: string; numero: number; estado: string; descripcion: string | null;
  fecha_ingreso: string; fecha_entrega: string | null; fecha_estimada_entrega: string | null;
  estado_actualizado_en: string | null; total: number | string; vehiculo_id: string | null; cliente_id: string | null;
};
type Producto = { id: string; nombre: string; cantidad: number | string; stock_minimo: number | string };
type Movimiento = { id: string; orden_id: string | null; tipo: string; monto: number | string; fecha: string; anulado_en?: string | null };
type Turno = { id: string; fecha_hora: string; estado: string; motivo: string | null };
type Certificado = { id: string; fecha_vencimiento: string | null; aplica: boolean; descripcion_publica: string; trabajo_id: string };
type Recordatorio = { id: string; titulo: string; programado_para: string; estado: string };

export type ResumenAsistente = {
  turnosHoy: number;
  ordenesAbiertas: number;
  saldoPendiente: number;
  productosBajos: number;
  alertas: AlertaAsistente[];
  actualizadoEn: string;
};

const TERMINALES = new Set(["entregado", "cancelado", "completado"]);
const diasEntre = (fecha: string, ahora: Date) => Math.floor((ahora.getTime() - new Date(fecha).getTime()) / 86_400_000);
const dinero = (valor: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(valor);
const nombreVehiculo = (v?: Vehiculo) => v ? [v.marca, v.modelo].filter(Boolean).join(" ") + (v.patente ? ` · ${v.patente}` : "") : "Vehículo";

export function calcularResumenAsistente(datos: {
  clientes: Cliente[]; vehiculos: Vehiculo[]; ordenes: Orden[]; productos: Producto[];
  movimientos: Movimiento[]; turnos: Turno[]; certificados: Certificado[]; recordatorios?: Recordatorio[];
}, ahora = new Date()): ResumenAsistente {
  const clientes = new Map(datos.clientes.map((c) => [c.id, c]));
  const vehiculos = new Map(datos.vehiculos.map((v) => [v.id, v]));
  const ingresosPorOrden = new Map<string, number>();
  for (const movimiento of datos.movimientos) {
    if (movimiento.anulado_en || !movimiento.orden_id || !["ingreso", "cobro"].includes(movimiento.tipo.toLowerCase())) continue;
    ingresosPorOrden.set(movimiento.orden_id, (ingresosPorOrden.get(movimiento.orden_id) ?? 0) + Number(movimiento.monto || 0));
  }

  const ordenesAbiertas = datos.ordenes.filter((o) => !TERMINALES.has(o.estado));
  const saldoPorOrden = new Map(datos.ordenes.map((o) => [o.id, Math.max(0, Number(o.total || 0) - (ingresosPorOrden.get(o.id) ?? 0))]));
  const saldoPendiente = [...saldoPorOrden.values()].reduce((a, b) => a + b, 0);
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const manana = new Date(hoy.getTime() + 86_400_000);
  const turnosHoy = datos.turnos.filter((t) => {
    const f = new Date(t.fecha_hora);
    return f >= hoy && f < manana && !["cancelado", "finalizado"].includes(t.estado);
  }).length;
  const productosBajos = datos.productos.filter((p) => Number(p.cantidad) <= (Number(p.stock_minimo) > 0 ? Number(p.stock_minimo) : 2));

  const alertas: AlertaAsistente[] = [];
  const agregar = (a: AlertaAsistente) => alertas.push(a);

  // 1. Cliente sin volver hace 180 días, medido desde su última orden registrada.
  const ultimaVisita = new Map<string, string>();
  for (const o of datos.ordenes) {
    if (!o.cliente_id) continue;
    const anterior = ultimaVisita.get(o.cliente_id);
    if (!anterior || new Date(o.fecha_ingreso) > new Date(anterior)) ultimaVisita.set(o.cliente_id, o.fecha_ingreso);
  }
  for (const [clienteId, fecha] of ultimaVisita) {
    const dias = diasEntre(fecha, ahora);
    const cliente = clientes.get(clienteId);
    if (dias >= 180 && cliente) agregar({
      id: `cliente-inactivo:${clienteId}`, regla: "cliente_inactivo", titulo: "Cliente sin volver",
      detalle: `${cliente.nombre} no registra visitas hace ${dias} días.`, nivel: "info", destino: "/panel/clientes",
    });
  }

  // 2. Problema repetido: coincidencia de descripción normalizada en al menos 3 órdenes del mismo vehículo.
  const visitasPorVehiculo = new Map<string, Orden[]>();
  for (const o of datos.ordenes) {
    if (!o.vehiculo_id || !o.descripcion?.trim()) continue;
    const grupo = visitasPorVehiculo.get(o.vehiculo_id) ?? [];
    grupo.push(o); visitasPorVehiculo.set(o.vehiculo_id, grupo);
  }
  for (const [vehiculoId, visitas] of visitasPorVehiculo) {
    const conteo = new Map<string, number>();
    for (const v of visitas) {
      const clave = (v.descripcion ?? "").toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
      if (clave.length >= 8) conteo.set(clave, (conteo.get(clave) ?? 0) + 1);
    }
    const repetido = [...conteo.values()].some((n) => n >= 3);
    if (repetido) agregar({
      id: `reincidencia:${vehiculoId}`, regla: "problema_recurrente", titulo: "Problema recurrente",
      detalle: `${nombreVehiculo(vehiculos.get(vehiculoId))} registra al menos 3 ingresos con una descripción coincidente. Revisá el historial.`,
      nivel: "aviso", destino: "/panel/ordenes",
    });
  }

  // 3. Orden abierta durante más de 3 días.
  for (const o of ordenesAbiertas) {
    const dias = diasEntre(o.fecha_ingreso, ahora);
    if (dias >= 3) agregar({
      id: `orden-abierta:${o.id}`, regla: "orden_abierta", titulo: `Orden #${o.numero} abierta`,
      detalle: `${nombreVehiculo(vehiculos.get(o.vehiculo_id ?? ""))} lleva ${dias} días con la orden abierta.`,
      nivel: "aviso", destino: "/panel/ordenes",
    });
  }

  // 4. Saldo pendiente con más de 15 días desde el ingreso de la orden.
  for (const o of datos.ordenes) {
    const saldo = saldoPorOrden.get(o.id) ?? 0;
    const dias = diasEntre(o.fecha_ingreso, ahora);
    if (saldo > 0 && dias >= 15) agregar({
      id: `deuda:${o.id}`, regla: "deuda_vencida", titulo: `Cobro pendiente · Orden #${o.numero}`,
      detalle: `Hay ${dinero(saldo)} pendientes desde hace ${dias} días.`, nivel: "urgente", destino: "/panel/ordenes",
    });
  }

  // 5. Reposición de stock según el mínimo configurado; si no existe, umbral inicial de 2 unidades.
  for (const p of productosBajos) agregar({
    id: `stock:${p.id}`, regla: "stock_bajo", titulo: "Stock bajo",
    detalle: `Quedan ${Number(p.cantidad)} unidades de ${p.nombre}.`, nivel: "aviso", destino: "/panel/stock",
  });

  // 6. Vehículo que lleva más de 3 días dentro del taller.
  for (const o of ordenesAbiertas) {
    const dias = diasEntre(o.fecha_ingreso, ahora);
    if (dias >= 3) agregar({
      id: `vehiculo-demorado:${o.id}`, regla: "vehiculo_demorado", titulo: "Vehículo demorado",
      detalle: `${nombreVehiculo(vehiculos.get(o.vehiculo_id ?? ""))} lleva ${dias} días en el taller.`,
      nivel: "aviso", destino: "/panel/ordenes",
    });
  }

  // 7. Turnos próximos: recordatorio para los turnos de hoy.
  for (const t of datos.turnos) {
    const f = new Date(t.fecha_hora);
    if (f >= hoy && f < manana && !["cancelado", "finalizado"].includes(t.estado)) agregar({
      id: `turno:${t.id}`, regla: "turno_hoy", titulo: "Turno de hoy",
      detalle: `${t.motivo?.trim() || "Tenés un turno agendado"} · ${f.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}.`,
      nivel: "info", destino: "/panel/turnos",
    });
  }

  // 8. Garantías que vencen dentro de los próximos 30 días.
  const limiteGarantia = new Date(hoy.getTime() + 30 * 86_400_000);
  for (const g of datos.certificados) {
    if (!g.aplica || !g.fecha_vencimiento) continue;
    const vencimiento = new Date(`${g.fecha_vencimiento}T00:00:00`);
    if (vencimiento >= hoy && vencimiento <= limiteGarantia) agregar({
      id: `garantia:${g.id}`, regla: "garantia_proxima", titulo: "Garantía próxima a vencer",
      detalle: `${g.descripcion_publica} · vence el ${new Date(g.fecha_vencimiento + "T00:00:00").toLocaleDateString("es-AR")}.`,
      nivel: "info", destino: "/panel/garantias",
    });
  }

  // 9. Orden lista para retirar que sigue abierta más de 24 horas.
  for (const o of ordenesAbiertas.filter((x) => x.estado === "listo_para_retirar")) {
    const dias = diasEntre(o.estado_actualizado_en ?? o.fecha_ingreso, ahora);
    if (dias >= 1) agregar({
      id: `retiro:${o.id}`, regla: "pendiente_retiro", titulo: `Orden #${o.numero} lista para retirar`,
      detalle: `${nombreVehiculo(vehiculos.get(o.vehiculo_id ?? ""))} sigue pendiente de entrega hace ${dias} días.`,
      nivel: "urgente", destino: "/panel/ordenes",
    });
  }

  // 10. Orden antigua sin fecha estimada de entrega: recordatorio para completar el seguimiento.
  for (const o of ordenesAbiertas) {
    if (!o.fecha_estimada_entrega && diasEntre(o.fecha_ingreso, ahora) >= 2) agregar({
      id: `sin-entrega-estimada:${o.id}`, regla: "sin_fecha_entrega", titulo: `Falta estimar la entrega · Orden #${o.numero}`,
      detalle: `${nombreVehiculo(vehiculos.get(o.vehiculo_id ?? ""))} no tiene fecha estimada de entrega cargada.`,
      nivel: "info", destino: "/panel/ordenes",
    });
  }

  // Los recordatorios manuales creados en el módulo anterior ahora también alimentan R&M Asistente.
  for (const r of datos.recordatorios ?? []) {
    if (r.estado !== "pendiente") continue;
    const fecha = new Date(r.programado_para);
    if (!Number.isFinite(fecha.getTime())) continue;
    if (fecha <= ahora) agregar({ id: `recordatorio:${r.id}`, regla: "recordatorio_vencido", titulo: r.titulo, detalle: `Recordatorio vencido desde ${fecha.toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}.`, nivel: "urgente", destino: "/panel/ia" });
    else if (fecha.getTime() - ahora.getTime() <= 24 * 60 * 60_000) agregar({ id: `recordatorio:${r.id}`, regla: "recordatorio_proximo", titulo: r.titulo, detalle: `Programado para ${fecha.toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}.`, nivel: "info", destino: "/panel/ia" });
  }

  const prioridad: Record<NivelAlerta, number> = { urgente: 0, aviso: 1, info: 2 };
  alertas.sort((a, b) => prioridad[a.nivel] - prioridad[b.nivel] || a.titulo.localeCompare(b.titulo, "es"));
  return { turnosHoy, ordenesAbiertas: ordenesAbiertas.length, saldoPendiente, productosBajos: productosBajos.length, alertas, actualizadoEn: ahora.toISOString() };
}

export const asistenteResumenQuery = (tallerId: string) => queryOptions({
  queryKey: ["asistente-resumen", tallerId],
  queryFn: async (): Promise<ResumenAsistente> => {
    const [clientes, vehiculos, ordenes, productos, movimientos, turnos, certificados, recordatorios] = await Promise.all([
      supabase.from("clientes").select("id,nombre,created_at").eq("taller_id", tallerId),
      supabase.from("vehiculos").select("id,patente,marca,modelo,cliente_id").eq("taller_id", tallerId),
      supabase.from("ordenes_trabajo").select("id,numero,estado,descripcion,fecha_ingreso,fecha_entrega,fecha_estimada_entrega,estado_actualizado_en,total,vehiculo_id,cliente_id").eq("taller_id", tallerId),
      supabase.from("stock_productos").select("id,nombre,cantidad,stock_minimo").eq("taller_id", tallerId),
      supabase.from("movimientos_caja").select("id,orden_id,tipo,monto,fecha,anulado_en").eq("taller_id", tallerId),
      supabase.from("turnos").select("id,fecha_hora,estado,motivo").eq("taller_id", tallerId),
      supabase.from("certificados_garantia").select("id,fecha_vencimiento,aplica,descripcion_publica,trabajo_id").eq("taller_id", tallerId),
      supabase.from("recordatorios").select("id,titulo,programado_para,estado").eq("taller_id", tallerId).eq("estado", "pendiente"),
    ]);
    const error = clientes.error ?? vehiculos.error ?? ordenes.error ?? productos.error ?? movimientos.error ?? turnos.error ?? certificados.error ?? recordatorios.error;
    if (error) throw error;
    return calcularResumenAsistente({
      clientes: clientes.data ?? [], vehiculos: vehiculos.data ?? [], ordenes: ordenes.data ?? [],
      productos: productos.data ?? [], movimientos: movimientos.data ?? [], turnos: turnos.data ?? [],
      certificados: certificados.data ?? [], recordatorios: recordatorios.data ?? [],
    });
  },
  staleTime: 60_000,
  refetchInterval: 60 * 60_000,
});
