import { describe, expect, it } from "vitest";
import { detectarConflictosTurno, turnoDisponible, type Turno } from "../lib/turnos";

const turno = (id: string, inicio: string, overrides: Partial<Turno> = {}): Turno => ({
  id, tallerId: "taller-1", fechaInicio: inicio, duracionMinutos: 60,
  estado: "reservado", mecanicoId: "mecanico-1", vehiculoId: "auto-1", motivo: "Service",
  ...overrides,
});

describe("agenda de turnos", () => {
  it("detecta superposición de mecánico y vehículo", () => {
    const conflictos = detectarConflictosTurno(
      turno("nuevo", "2026-12-04T10:30:00-03:00"),
      [turno("existente", "2026-12-04T10:00:00-03:00")],
    );
    expect(conflictos.map((c) => c.motivo)).toEqual(["mismo_mecanico", "mismo_vehiculo"]);
  });

  it("permite turnos consecutivos sin superposición", () => {
    expect(turnoDisponible(
      turno("nuevo", "2026-12-04T11:00:00-03:00"),
      [turno("existente", "2026-12-04T10:00:00-03:00")],
    )).toBe(true);
  });

  it("no mezcla talleres ni mecánicos diferentes", () => {
    const existente = turno("existente", "2026-12-04T10:00:00-03:00", { tallerId: "otro", vehiculoId: "otro-auto" });
    expect(detectarConflictosTurno(turno("nuevo", "2026-12-04T10:15:00-03:00"), [existente])).toHaveLength(0);
    const otroMecanico = turno("otro", "2026-12-04T10:15:00-03:00", { mecanicoId: "mecanico-2", vehiculoId: "otro-auto" });
    expect(detectarConflictosTurno(turno("nuevo", "2026-12-04T10:15:00-03:00"), [otroMecanico])).toHaveLength(0);
  });

  it("ignora turnos cancelados y finalizados", () => {
    const cancelado = turno("cancelado", "2026-12-04T10:00:00-03:00", { estado: "cancelado" });
    expect(detectarConflictosTurno(turno("nuevo", "2026-12-04T10:15:00-03:00"), [cancelado])).toHaveLength(0);
  });

  it("rechaza fechas inválidas y duraciones fuera de rango", () => {
    expect(() => detectarConflictosTurno(turno("nuevo", "no-es-fecha"), [])).toThrow("fecha");
    expect(() => detectarConflictosTurno(turno("nuevo", "2026-12-04T10:00:00Z", { duracionMinutos: 0 }), [])).toThrow(RangeError);
  });
});
