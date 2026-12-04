import { describe, expect, it } from "vitest";
import { calcularStock, listarReposicion, type MovimientoStock, type ProductoStock } from "../lib/inventario";

const producto: ProductoStock = { id: "filtro-1", nombre: "Filtro de aceite", stockInicial: 5, stockMinimo: 2 };
const movimiento = (id: string, tipo: MovimientoStock["tipo"], cantidad: number, fecha: string): MovimientoStock => ({
  id, productoId: producto.id, tipo, cantidad, fecha, motivo: "Prueba",
});

describe("inventario", () => {
  it("suma entradas y resta salidas cronológicamente", () => {
    const result = calcularStock(producto, [
      movimiento("s", "salida", 2, "2026-01-02T10:00:00Z"),
      movimiento("e", "entrada", 4, "2026-01-03T10:00:00Z"),
    ]);
    expect(result.stock).toBe(7);
    expect(result.movimientosAplicados).toBe(2);
    expect(result.bajoMinimo).toBe(false);
  });

  it("interpreta el ajuste como conteo físico absoluto", () => {
    const result = calcularStock(producto, [
      movimiento("e", "entrada", 4, "2026-01-02T10:00:00Z"),
      movimiento("a", "ajuste", 3, "2026-01-03T10:00:00Z"),
    ]);
    expect(result.stock).toBe(3);
  });

  it("no cuenta movimientos anulados ni de otros productos", () => {
    const result = calcularStock(producto, [
      { ...movimiento("x", "salida", 5, "2026-01-02T10:00:00Z"), anulado: true },
      { ...movimiento("y", "salida", 4, "2026-01-02T10:00:00Z"), productoId: "otro" },
    ]);
    expect(result.stock).toBe(5);
    expect(result.movimientosAplicados).toBe(0);
  });

  it("impide dejar stock negativo", () => {
    expect(() => calcularStock(producto, [movimiento("s", "salida", 6, "2026-01-02T10:00:00Z")])).toThrow(RangeError);
  });

  it("rechaza IDs duplicados, fechas inválidas y cantidades negativas", () => {
    expect(() => calcularStock(producto, [
      movimiento("x", "entrada", 1, "2026-01-01"),
      movimiento("x", "entrada", 1, "2026-01-02"),
    ])).toThrow("identificador");
    expect(() => calcularStock(producto, [movimiento("x", "entrada", -1, "2026-01-01")])).toThrow(RangeError);
    expect(() => calcularStock(producto, [movimiento("x", "entrada", 1, "fecha")])).toThrow("fecha");
  });

  it("ordena alertas de reposición y excluye productos inactivos", () => {
    const result = listarReposicion([
      { ...producto, stockMinimo: 5 },
      { id: "bujia", nombre: "Bujía", stockInicial: 0, stockMinimo: 1 },
      { id: "inactivo", nombre: "Inactivo", stockInicial: 0, stockMinimo: 1, activo: false },
    ], []);
    expect(result.map((item) => item.productoId)).toEqual(["bujia", "filtro-1"]);
  });
});
