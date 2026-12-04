/**
 * Garantías por reparación para el historial público del QR.
 * Las fechas son YYYY-MM-DD (sin hora) para evitar diferencias de zona horaria.
 * El QR sólo debe recibir estos datos después de validar la visibilidad pública
 * del trabajo en el servidor y la pertenencia al mismo taller/vehículo.
 */

export type EstadoGarantia = "vigente" | "vencida" | "sin_garantia";

export interface GarantiaReparacion {
  reparacionId: string;
  descripcionPublica: string;
  fechaInicio: string;
  fechaVencimiento: string | null;
}

export interface GarantiaPublica extends GarantiaReparacion {
  estado: EstadoGarantia;
  mensaje: string;
}

function parseFecha(fecha: string, nombre: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    throw new Error(`${nombre} debe tener formato AAAA-MM-DD`);
  }
  const date = new Date(`${fecha}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== fecha) {
    throw new Error(`${nombre} no es una fecha válida`);
  }
  return date;
}

/** Calcula una fecha de vencimiento inclusiva: 30 días desde el inicio vence ese día. */
export function calcularFechaVencimientoGarantia(fechaInicio: string, dias: number): string {
  const inicio = parseFecha(fechaInicio, "La fecha de inicio");
  if (!Number.isInteger(dias) || dias < 0 || dias > 3650) {
    throw new RangeError("La duración de la garantía debe ser un número entero entre 0 y 3650 días");
  }
  inicio.setUTCDate(inicio.getUTCDate() + dias);
  return inicio.toISOString().slice(0, 10);
}

/** Devuelve el estado usando la fecha local del taller suministrada explícitamente. */
export function obtenerEstadoGarantia(
  garantia: GarantiaReparacion,
  fechaActual: string,
): GarantiaPublica {
  if (!garantia.reparacionId.trim()) throw new Error("La reparación debe tener identificador");
  if (!garantia.descripcionPublica.trim()) throw new Error("La reparación debe tener descripción pública");
  parseFecha(garantia.fechaInicio, "La fecha de inicio");
  const hoy = parseFecha(fechaActual, "La fecha actual");

  if (garantia.fechaVencimiento === null) {
    return { ...garantia, estado: "sin_garantia", mensaje: "Esta reparación no tiene garantía registrada." };
  }

  const vencimiento = parseFecha(garantia.fechaVencimiento, "La fecha de vencimiento");
  if (vencimiento < parseFecha(garantia.fechaInicio, "La fecha de inicio")) {
    throw new Error("La fecha de vencimiento no puede ser anterior al inicio de la garantía");
  }

  if (hoy <= vencimiento) {
    return {
      ...garantia,
      estado: "vigente",
      mensaje: `Garantía vigente hasta el ${garantia.fechaVencimiento}.`,
    };
  }

  return {
    ...garantia,
    estado: "vencida",
    mensaje: `Garantía vencida el ${garantia.fechaVencimiento}.`,
  };
}

export interface CertificadoGarantiaSnapshot {
  id: string;
  tallerId: string;
  trabajoId: string;
  aplica: boolean;
  descripcionPublica: string;
  fechaInicio: string;
  fechaVencimiento: string | null;
  dias: number | null;
  condiciones: string;
  presetNombre: string | null;
}

export type OpcionGarantia =
  | { tipo: "sin_garantia"; condiciones?: string }
  | { tipo: "preset"; nombre: string; dias: number; condiciones: string }
  | { tipo: "personalizada"; dias?: number; fechaVencimiento?: string; condiciones: string };

/**
 * Congela los términos elegidos al emitir el certificado. No conserva una
 * referencia viva al preset: editarlo después no modifica este snapshot.
 */
export function crearSnapshotCertificadoGarantia(input: {
  id: string;
  tallerId: string;
  trabajoId: string;
  descripcionPublica: string;
  fechaInicio: string;
  opcion: OpcionGarantia;
}): CertificadoGarantiaSnapshot {
  for (const [nombre, valor] of [
    ["Identificador", input.id],
    ["Taller", input.tallerId],
    ["Trabajo", input.trabajoId],
    ["Descripción pública", input.descripcionPublica],
  ] as const) {
    if (!valor.trim()) throw new Error(`${nombre} es obligatorio`);
  }
  parseFecha(input.fechaInicio, "La fecha de inicio");

  if (input.opcion.tipo === "sin_garantia") {
    return {
      id: input.id,
      tallerId: input.tallerId,
      trabajoId: input.trabajoId,
      aplica: false,
      descripcionPublica: input.descripcionPublica.trim(),
      fechaInicio: input.fechaInicio,
      fechaVencimiento: null,
      dias: null,
      condiciones: input.opcion.condiciones?.trim() || "Sin garantía pactada para esta reparación.",
      presetNombre: null,
    };
  }

  const nombre = input.opcion.tipo === "preset" ? input.opcion.nombre.trim() : null;
  if (input.opcion.tipo === "preset" && !nombre) throw new Error("El nombre del preset es obligatorio");
  const condiciones = input.opcion.condiciones.trim();
  if (!condiciones) throw new Error("Las condiciones de garantía son obligatorias");

  let dias: number;
  let fechaVencimiento: string;
  if (input.opcion.tipo === "personalizada" && input.opcion.fechaVencimiento) {
    const vencimiento = parseFecha(input.opcion.fechaVencimiento, "La fecha de vencimiento");
    const inicio = parseFecha(input.fechaInicio, "La fecha de inicio");
    if (vencimiento < inicio) throw new Error("La fecha de vencimiento no puede ser anterior al inicio");
    dias = Math.round((vencimiento.getTime() - inicio.getTime()) / 86_400_000);
    fechaVencimiento = input.opcion.fechaVencimiento;
  } else {
    if (input.opcion.dias === undefined) throw new Error("Indicá los días o la fecha de vencimiento");
    dias = input.opcion.dias;
    fechaVencimiento = calcularFechaVencimientoGarantia(input.fechaInicio, dias);
  }

  return {
    id: input.id,
    tallerId: input.tallerId,
    trabajoId: input.trabajoId,
    aplica: true,
    descripcionPublica: input.descripcionPublica.trim(),
    fechaInicio: input.fechaInicio,
    fechaVencimiento,
    dias,
    condiciones,
    presetNombre: nombre,
  };
}
