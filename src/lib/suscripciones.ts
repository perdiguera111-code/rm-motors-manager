/**
 * Reglas comerciales de R&M Motors Manager.
 *
 * Existe un único producto con todas las funciones. La modalidad de cobro
 * puede ser mensual recurrente o licencia de por vida; nunca determina
 * qué módulos puede usar un taller.
 *
 * Los importes se configuran fuera del código y se expresan en unidades
 * menores (centavos). No se inventan precios por defecto.
 */
export const PRODUCTO_RM = {
  codigo: "rm-motors-manager-unico",
  nombre: "R&M Motors Manager",
  funcionesIncluidas: "todas",
} as const;

export type ModalidadCobro = "mensual" | "de_por_vida";
export type EstadoSuscripcion =
  | "pendiente"
  | "activa"
  | "pago_pendiente"
  | "cancelada"
  | "vencida"
  | "revocada";

export interface ConfiguracionComercial {
  moneda: "ARS";
  precioMensualCentavos: number | null;
  precioDePorVidaCentavos: number | null;
  diasGracia: number;
}

export interface EstadoAccesoTaller {
  modalidad: ModalidadCobro;
  estado: EstadoSuscripcion;
  periodoHasta?: string | null;
  graciaHasta?: string | null;
  licenciaDePorVidaOtorgadaEn?: string | null;
}

export interface ResultadoAcceso {
  permitido: boolean;
  motivo: "licencia_permanente" | "periodo_pagado" | "periodo_de_gracia" | "pago_requerido" | "vencido";
  funciones: "todas" | "ninguna";
}

const importeValido = (importe: number | null): importe is number =>
  importe !== null && Number.isSafeInteger(importe) && importe > 0;

/** Valida los importes antes de habilitar la venta. No asigna precios automáticamente. */
export function validarConfiguracionComercial(config: ConfiguracionComercial): void {
  if (config.moneda !== "ARS") throw new Error("La moneda comercial debe ser ARS");
  if (!Number.isInteger(config.diasGracia) || config.diasGracia < 0 || config.diasGracia > 30) {
    throw new RangeError("Los días de gracia deben estar entre 0 y 30");
  }
  if (config.precioMensualCentavos !== null && !importeValido(config.precioMensualCentavos)) {
    throw new RangeError("El precio mensual debe ser un importe positivo en centavos");
  }
  if (config.precioDePorVidaCentavos !== null && !importeValido(config.precioDePorVidaCentavos)) {
    throw new RangeError("El precio de por vida debe ser un importe positivo en centavos");
  }
  if (
    config.precioMensualCentavos !== null &&
    config.precioDePorVidaCentavos !== null &&
    config.precioDePorVidaCentavos <= config.precioMensualCentavos
  ) {
    throw new RangeError("La licencia de por vida debe costar más que un mes de suscripción");
  }
}

/** Devuelve el importe que corresponde a la única modalidad elegida. */
export function obtenerPrecioCentavos(
  modalidad: ModalidadCobro,
  config: ConfiguracionComercial,
): number {
  validarConfiguracionComercial(config);
  const precio = modalidad === "mensual"
    ? config.precioMensualCentavos
    : config.precioDePorVidaCentavos;
  if (precio === null) throw new Error("El precio de esta modalidad todavía no fue configurado");
  return precio;
}

/**
 * Todas las modalidades habilitan el mismo producto completo.
 * La fecha de fin se interpreta como límite exclusivo.
 */
export function evaluarAccesoTaller(
  suscripcion: EstadoAccesoTaller | null,
  ahora: Date = new Date(),
): ResultadoAcceso {
  const denegado: ResultadoAcceso = {
    permitido: false,
    motivo: "pago_requerido",
    funciones: "ninguna",
  };
  if (!suscripcion) return denegado;
  if (suscripcion.estado === "revocada") {
    return { permitido: false, motivo: "vencido", funciones: "ninguna" };
  }

  if (
    suscripcion.modalidad === "de_por_vida" &&
    suscripcion.estado === "activa" &&
    suscripcion.licenciaDePorVidaOtorgadaEn
  ) {
    return { permitido: true, motivo: "licencia_permanente", funciones: "todas" };
  }

  if (suscripcion.estado === "activa" || suscripcion.estado === "cancelada") {
    if (suscripcion.periodoHasta && Date.parse(suscripcion.periodoHasta) > ahora.getTime()) {
      return { permitido: true, motivo: "periodo_pagado", funciones: "todas" };
    }
  }

  if (
    suscripcion.estado === "pago_pendiente" &&
    suscripcion.graciaHasta &&
    Date.parse(suscripcion.graciaHasta) > ahora.getTime()
  ) {
    return { permitido: true, motivo: "periodo_de_gracia", funciones: "todas" };
  }

  return {
    permitido: false,
    motivo: suscripcion.estado === "vencida" ? "vencido" : "pago_requerido",
    funciones: "ninguna",
  };
}

/** Crea una fecha de gracia desde el momento en que se detecta el impago. */
export function calcularFinDeGracia(
  desde: Date,
  diasGracia: number,
): string {
  if (!Number.isInteger(diasGracia) || diasGracia < 0 || diasGracia > 30) {
    throw new RangeError("Los días de gracia deben estar entre 0 y 30");
  }
  const fin = new Date(desde);
  fin.setUTCDate(fin.getUTCDate() + diasGracia);
  return fin.toISOString();
}
