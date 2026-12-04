import { describe, expect, it } from "vitest";
import { calcularResumenMensualGastos, type GastoTaller } from "../lib/gastos";

const gasto = (id: string, importe: number, overrides: Partial<GastoTaller> = {}): GastoTaller => ({
  id, tallerId: "taller-1", fecha: "2026-12-04T10:00:00-03:00",
  concepto: "Compra de prueba", categoria: "insumos", importe, pagado: true, ...overrides,
});

describe("resumen mensual de gastos", () => {
  it("separa gastos pagados y pendientes y agrupa por categoría", () => {
    const result = calcularResumenMensualGastos("taller-1", "2026-12", [
      gasto("1", 10_000),
      gasto("2", 5_000, { pagado: false, categoria: "servicios" }),
    ]);
    expect(result.totalRegistrado).toBe(15_000);
    expect(result.totalPagado).toBe(10_000);
    expect(result.totalPendiente).toBe(5_000);
    expect(result.porCategoria).toEqual({ insumos: 10_000, servicios: 5_000 });
  });

  it("no mezcla talleres ni períodos y excluye gastos anulados", () => {
    const result = calcularResumenMensualGastos("taller-1", "2026-12", [
      gasto("1", 10_000),
      gasto("2", 20_000, { tallerId: "taller-2" }),
      gasto("3", 30_000, { fecha: "2026-11-30T23:00:00-03:00" }),
      gasto("4", 40_000, { anulado: true }),
    ]);
    expect(result.totalRegistrado).toBe(10_000);
    expect(result.cantidadGastos).toBe(1);
  });

  it("rechaza período inválido, importes negativos e identificadores duplicados", () => {
    expect(() => calcularResumenMensualGastos("taller-1", "diciembre", [])).toThrow("formato");
    expect(() => calcularResumenMensualGastos("taller-1", "2026-12", [gasto("1", -1)])).toThrow(RangeError);
    expect(() => calcularResumenMensualGastos("taller-1", "2026-12", [gasto("x", 1), gasto("x", 2)])).toThrow("identificador");
  });
});
