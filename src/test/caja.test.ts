import { describe, expect, it } from "vitest";
import { calcularArqueoCaja, type MovimientoCaja } from "../lib/caja";

const mov = (id: string, tipo: MovimientoCaja["tipo"], medio: MovimientoCaja["medio"], monto: number): MovimientoCaja => ({
  id, tipo, medio, monto, fecha: "2026-12-04T10:00:00-03:00", concepto: "Movimiento de prueba",
});

describe("calcularArqueoCaja", () => {
  it("calcula el efectivo esperado sin mezclar transferencias ni tarjetas", () => {
    const result = calcularArqueoCaja(10_000, [
      mov("1", "ingreso", "efectivo", 5_000),
      mov("2", "egreso", "efectivo", 2_000),
      mov("3", "ingreso", "transferencia", 20_000),
      mov("4", "ingreso", "tarjeta", 8_000),
    ]);
    expect(result.efectivoEsperado).toBe(13_000);
    expect(result.totalNoEfectivo).toBe(28_000);
    expect(result.estado).toBe("abierta");
  });

  it("determina cierre cuadrado, sobrante y faltante", () => {
    const movimientos = [mov("1", "ingreso", "efectivo", 5_000)];
    expect(calcularArqueoCaja(10_000, movimientos, 15_000).estado).toBe("cuadrada");
    expect(calcularArqueoCaja(10_000, movimientos, 16_000).diferencia).toBe(1_000);
    expect(calcularArqueoCaja(10_000, movimientos, 14_000).estado).toBe("faltante");
  });

  it("ignora movimientos anulados en los totales", () => {
    const result = calcularArqueoCaja(1_000, [{ ...mov("1", "ingreso", "efectivo", 9_000), anulado: true }]);
    expect(result.efectivoEsperado).toBe(1_000);
    expect(result.cantidadMovimientos).toBe(0);
  });

  it("rechaza duplicados, importes negativos y caja con saldo físico negativo", () => {
    expect(() => calcularArqueoCaja(0, [mov("x", "ingreso", "efectivo", 1), mov("x", "ingreso", "efectivo", 1)])).toThrow("identificador");
    expect(() => calcularArqueoCaja(0, [mov("x", "egreso", "efectivo", 1)])).toThrow(RangeError);
    expect(() => calcularArqueoCaja(0, [mov("x", "ingreso", "efectivo", -1)])).toThrow(RangeError);
  });

  it("valida el conteo físico al cerrar", () => {
    expect(() => calcularArqueoCaja(0, [], -1)).toThrow(RangeError);
  });
});
