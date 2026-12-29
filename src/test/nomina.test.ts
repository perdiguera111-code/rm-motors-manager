import { describe, expect, it } from "vitest";
import { calcularAguinaldoCompleto, calcularMedioAguinaldo, type EmpleadoNomina } from "../lib/nomina";

const empleado = (overrides: Partial<EmpleadoNomina> = {}): EmpleadoNomina => ({
  id: "empleado-1",
  nombre: "Mecánico",
  apellido: null,
  sueldo_mensual: 100_000,
  frecuencia_pago: "mensual",
  fecha_ingreso: "2025-01-01",
  ...overrides,
});

describe("cálculo de aguinaldo", () => {
  it("usa el sueldo actual cuando todavía no existe historial salarial", () => {
    expect(calcularMedioAguinaldo(empleado(), [], "2026-06-30")).toBe(50_000);
  });

  it("toma la mayor remuneración vigente dentro del semestre", () => {
    const historial = [
      { empleado_id: "empleado-1", sueldo_mensual: 100_000, vigente_desde: "2026-01-01" },
      { empleado_id: "empleado-1", sueldo_mensual: 120_000, vigente_desde: "2026-04-01" },
    ];
    expect(calcularMedioAguinaldo(empleado({ sueldo_mensual: 120_000 }), historial, "2026-06-30")).toBe(60_000);
  });

  it("no aplica al semestre un sueldo cuya vigencia comienza en el futuro", () => {
    const historial = [
      { empleado_id: "empleado-1", sueldo_mensual: 150_000, vigente_desde: "2026-07-01" },
    ];
    expect(calcularMedioAguinaldo(empleado({ sueldo_mensual: 150_000 }), historial, "2026-06-30")).toBe(0);
  });

  it("calcula el proporcional según la fecha de ingreso", () => {
    const expected = Math.round((100_000 * 0.5 * 91 / 181) * 100) / 100;
    expect(calcularMedioAguinaldo(empleado({ fecha_ingreso: "2026-04-01" }), [], "2026-06-30")).toBe(expected);
  });

  it("suma los dos semestres para el aguinaldo completo", () => {
    expect(calcularAguinaldoCompleto(empleado(), [], "2026-12-31")).toBe(100_000);
  });
});
