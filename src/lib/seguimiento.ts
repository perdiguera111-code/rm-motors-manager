/** Reglas puras para el seguimiento público de cada reparación. */
export type EstadoReparacion =
  | "recibido"
  | "diagnostico"
  | "esperando_autorizacion"
  | "esperando_repuestos"
  | "reparacion"
  | "pruebas"
  | "listo_para_retirar"
  | "entregado"
  | "no_realizado";

export const ETIQUETAS_ESTADO_REPARACION: Record<EstadoReparacion, string> = {
  recibido: "Vehículo recibido",
  diagnostico: "En diagnóstico",
  esperando_autorizacion: "Esperando autorización",
  esperando_repuestos: "Esperando repuestos",
  reparacion: "En reparación",
  pruebas: "En pruebas",
  listo_para_retirar: "Listo para retirar",
  entregado: "Entregado",
  no_realizado: "No realizado",
};

const TRANSICIONES: Record<EstadoReparacion, readonly EstadoReparacion[]> = {
  recibido: ["diagnostico", "no_realizado"],
  diagnostico: ["esperando_autorizacion", "esperando_repuestos", "reparacion", "no_realizado"],
  esperando_autorizacion: ["diagnostico", "esperando_repuestos", "reparacion", "no_realizado"],
  esperando_repuestos: ["diagnostico", "reparacion", "no_realizado"],
  reparacion: ["diagnostico", "esperando_autorizacion", "esperando_repuestos", "pruebas", "listo_para_retirar", "no_realizado"],
  pruebas: ["reparacion", "listo_para_retirar"],
  listo_para_retirar: ["reparacion", "entregado"],
  entregado: [],
  no_realizado: [],
};

export function puedeCambiarEstadoReparacion(actual: EstadoReparacion, siguiente: EstadoReparacion): boolean {
  return TRANSICIONES[actual].includes(siguiente);
}

export function validarCambioEstadoReparacion(actual: EstadoReparacion, siguiente: EstadoReparacion): void {
  if (!puedeCambiarEstadoReparacion(actual, siguiente)) {
    throw new Error(`No se permite pasar una reparación de "${actual}" a "${siguiente}"`);
  }
}

export interface ReparacionSeguimiento {
  id: string;
  descripcionPublica: string;
  estado: EstadoReparacion;
}

export function calcularAvanceReparaciones(reparaciones: ReparacionSeguimiento[]) {
  if (reparaciones.some((r) => !r.id.trim() || !r.descripcionPublica.trim())) {
    throw new Error("Cada reparación debe tener identificador y descripción pública");
  }
  const total = reparaciones.length;
  const finalizadas = reparaciones.filter((r) => r.estado === "entregado" || r.estado === "no_realizado").length;
  const entregadas = reparaciones.filter((r) => r.estado === "entregado").length;
  return {
    total,
    finalizadas,
    entregadas,
    pendientes: total - finalizadas,
    porcentaje: total === 0 ? 0 : Math.round((finalizadas / total) * 100),
  };
}

/** No se inventa una fecha: null significa que el taller no informó ETA. */
export function validarFechaEstimada(fecha: string | null): string | null {
  if (fecha === null || fecha.trim() === "") return null;
  const parsed = new Date(fecha);
  if (!Number.isFinite(parsed.getTime())) throw new Error("La fecha estimada no es válida");
  return parsed.toISOString();
}
