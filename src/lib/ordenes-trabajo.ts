/**
 * Reglas de dominio para órdenes de trabajo.
 * No persiste datos: las operaciones de UI/servidor deben guardar el resultado
 * y registrar el actor y la fecha en el historial de auditoría.
 */

export type EstadoOrden =
  | "recibido"
  | "diagnostico"
  | "esperando_autorizacion"
  | "reparacion"
  | "esperando_repuestos"
  | "pruebas"
  | "listo_para_retirar"
  | "completado"
  | "entregado"
  | "cancelado";

export type EstadoTrabajo =
  | "recibido"
  | "diagnostico"
  | "esperando_autorizacion"
  | "esperando_repuestos"
  | "reparacion"
  | "pruebas"
  | "listo_para_retirar"
  | "entregado"
  | "no_realizado";

export interface TrabajoOrden {
  id: string;
  descripcion: string;
  estado: EstadoTrabajo;
}

const TRANSICIONES: Record<EstadoOrden, readonly EstadoOrden[]> = {
  recibido: ["diagnostico", "listo_para_retirar", "cancelado"],
  diagnostico: ["esperando_autorizacion", "reparacion", "esperando_repuestos", "listo_para_retirar", "cancelado"],
  esperando_autorizacion: ["diagnostico", "reparacion", "esperando_repuestos", "listo_para_retirar", "cancelado"],
  reparacion: ["diagnostico", "esperando_autorizacion", "esperando_repuestos", "pruebas", "listo_para_retirar", "cancelado"],
  esperando_repuestos: ["diagnostico", "reparacion", "listo_para_retirar", "cancelado"],
  pruebas: ["reparacion", "listo_para_retirar"],
  listo_para_retirar: ["reparacion", "entregado"],
  completado: ["reparacion", "listo_para_retirar", "entregado"],
  entregado: [],
  cancelado: [],
};

export function puedeCambiarEstadoOrden(actual: EstadoOrden, siguiente: EstadoOrden): boolean {
  return TRANSICIONES[actual].includes(siguiente);
}

export function validarCambioEstadoOrden(actual: EstadoOrden, siguiente: EstadoOrden): void {
  if (!puedeCambiarEstadoOrden(actual, siguiente)) {
    throw new Error(`No se permite pasar una orden de "${actual}" a "${siguiente}"`);
  }
}

export function calcularAvanceTrabajos(trabajos: TrabajoOrden[]): {
  total: number;
  completados: number;
  pendientes: number;
  porcentaje: number;
} {
  if (trabajos.some((trabajo) => !trabajo.id.trim() || !trabajo.descripcion.trim())) {
    throw new Error("Cada trabajo debe tener identificador y descripción");
  }
  const total = trabajos.length;
  const completados = trabajos.filter((trabajo) => ["listo_para_retirar", "entregado", "no_realizado"].includes(trabajo.estado)).length;
  const pendientes = total - completados;
  return {
    total,
    completados,
    pendientes,
    porcentaje: total === 0 ? 0 : Math.round((completados / total) * 100),
  };
}

/** Impide marcar como entregada una orden con trabajos pendientes. */
export function validarEntregaOrden(estado: EstadoOrden, trabajos: TrabajoOrden[]): void {
  if (estado !== "completado" && estado !== "listo_para_retirar") {
    throw new Error("La orden debe estar lista para retirar antes de entregarse");
  }
  const avance = calcularAvanceTrabajos(trabajos);
  if (avance.pendientes > 0) {
    throw new Error("No se puede entregar: todavía hay trabajos sin completar");
  }
}
