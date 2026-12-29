import { describe, expect, it } from "vitest";
import {
  calcularAvanceReparaciones,
  puedeCambiarEstadoReparacion,
  validarCambioEstadoReparacion,
  validarFechaEstimada,
  type ReparacionSeguimiento,
} from "../lib/seguimiento";

const reparaciones: ReparacionSeguimiento[] = [
  { id: "a", descripcionPublica: "Distribución", estado: "entregado" },
  { id: "b", descripcionPublica: "Bomba de agua", estado: "reparacion" },
];

describe("seguimiento individual de reparaciones", () => {
  it("permite avanzar por el flujo de diagnóstico, reparación y pruebas", () => {
    expect(puedeCambiarEstadoReparacion("recibido", "diagnostico")).toBe(true);
    expect(puedeCambiarEstadoReparacion("diagnostico", "reparacion")).toBe(true);
    expect(puedeCambiarEstadoReparacion("reparacion", "pruebas")).toBe(true);
    expect(puedeCambiarEstadoReparacion("reparacion", "listo_para_retirar")).toBe(true);
    expect(puedeCambiarEstadoReparacion("esperando_repuestos", "listo_para_retirar")).toBe(false);
    expect(puedeCambiarEstadoReparacion("pruebas", "listo_para_retirar")).toBe(true);
  });

  it("no permite saltar directamente de recibido a entregado", () => {
    expect(puedeCambiarEstadoReparacion("recibido", "entregado")).toBe(false);
    expect(() => validarCambioEstadoReparacion("recibido", "entregado")).toThrow();
  });

  it("no permite modificar una reparación ya entregada", () => {
    expect(puedeCambiarEstadoReparacion("entregado", "reparacion")).toBe(false);
  });

  it("calcula avance sin considerar trabajos no realizados como entregados", () => {
    expect(calcularAvanceReparaciones(reparaciones)).toEqual({
      total: 2, finalizadas: 1, entregadas: 1, pendientes: 1, porcentaje: 50,
    });
  });

  it("devuelve cero cuando todavía no hay reparaciones", () => {
    expect(calcularAvanceReparaciones([]).porcentaje).toBe(0);
  });

  it("valida la descripción pública", () => {
    expect(() => calcularAvanceReparaciones([{ id: "", descripcionPublica: "", estado: "recibido" }])).toThrow();
  });

  it("no inventa ETA cuando está vacía", () => {
    expect(validarFechaEstimada(null)).toBeNull();
    expect(validarFechaEstimada("")).toBeNull();
  });

  it("normaliza ETA a ISO y rechaza fechas inválidas", () => {
    expect(validarFechaEstimada("2026-12-05T15:00:00-03:00")).toBe("2026-12-05T18:00:00.000Z");
    expect(() => validarFechaEstimada("mañana")).toThrow(/fecha estimada/);
  });
});
