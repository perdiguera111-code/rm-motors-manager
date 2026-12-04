/**
 * Reglas puras de agenda del taller.
 * La disponibilidad definitiva debe comprobarse también en servidor/BD
 * para evitar reservas simultáneas desde distintos dispositivos.
 */

export type EstadoTurno = "reservado" | "confirmado" | "en_curso" | "finalizado" | "cancelado";

export interface Turno {
  id: string;
  tallerId: string;
  fechaInicio: string;
  duracionMinutos: number;
  estado: EstadoTurno;
  /** Mecánico asignado; null significa turno sin asignación individual. */
  mecanicoId?: string | null;
  clienteId?: string;
  vehiculoId?: string;
  motivo: string;
}

export interface ConflictoTurno {
  turnoId: string;
  fechaInicio: string;
  fechaFin: string;
  motivo: "mismo_mecanico" | "mismo_vehiculo";
}

const ESTADOS_ACTIVOS: EstadoTurno[] = ["reservado", "confirmado", "en_curso"];

function validarTurno(turno: Turno): number {
  if (!turno.id.trim() || !turno.tallerId.trim() || !turno.motivo.trim()) {
    throw new Error("El turno requiere identificador, taller y motivo");
  }
  const inicio = Date.parse(turno.fechaInicio);
  if (!Number.isFinite(inicio)) throw new Error("La fecha de inicio del turno no es válida");
  if (!Number.isInteger(turno.duracionMinutos) || turno.duracionMinutos <= 0 || turno.duracionMinutos > 24 * 60) {
    throw new RangeError("La duración debe ser un número entero entre 1 y 1440 minutos");
  }
  if (!["reservado", "confirmado", "en_curso", "finalizado", "cancelado"].includes(turno.estado)) {
    throw new Error("El estado del turno no es válido");
  }
  return inicio;
}

const fin = (turno: Turno, inicio = Date.parse(turno.fechaInicio)) => inicio + turno.duracionMinutos * 60_000;

/** Busca cruces sólo dentro del mismo taller y omite turnos cancelados/finalizados. */
export function detectarConflictosTurno(nuevo: Turno, existentes: Turno[]): ConflictoTurno[] {
  const inicioNuevo = validarTurno(nuevo);
  if (!ESTADOS_ACTIVOS.includes(nuevo.estado)) return [];
  const finNuevo = fin(nuevo, inicioNuevo);
  const ids = new Set<string>();

  return existentes.flatMap((existente) => {
    const inicioExistente = validarTurno(existente);
    if (ids.has(existente.id)) throw new Error("La agenda contiene identificadores de turno duplicados");
    ids.add(existente.id);
    if (existente.id === nuevo.id || existente.tallerId !== nuevo.tallerId || !ESTADOS_ACTIVOS.includes(existente.estado)) {
      return [];
    }
    const seSuperponen = inicioNuevo < fin(existente, inicioExistente) && inicioExistente < finNuevo;
    if (!seSuperponen) return [];

    const mismoMecanico = Boolean(nuevo.mecanicoId && existente.mecanicoId && nuevo.mecanicoId === existente.mecanicoId);
    const mismoVehiculo = Boolean(nuevo.vehiculoId && existente.vehiculoId && nuevo.vehiculoId === existente.vehiculoId);
    const conflictos: ConflictoTurno[] = [];
    if (mismoMecanico) conflictos.push({
      turnoId: existente.id,
      fechaInicio: existente.fechaInicio,
      fechaFin: new Date(fin(existente, inicioExistente)).toISOString(),
      motivo: "mismo_mecanico",
    });
    if (mismoVehiculo) conflictos.push({
      turnoId: existente.id,
      fechaInicio: existente.fechaInicio,
      fechaFin: new Date(fin(existente, inicioExistente)).toISOString(),
      motivo: "mismo_vehiculo",
    });
    return conflictos;
  });
}

/** Indica si un turno puede guardarse sin pisar agenda del mecánico ni del vehículo. */
export function turnoDisponible(nuevo: Turno, existentes: Turno[]): boolean {
  return detectarConflictosTurno(nuevo, existentes).length === 0;
}
