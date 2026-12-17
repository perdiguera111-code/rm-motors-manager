import { describe, expect, it } from "vitest";
import {
  calcularAvanceTrabajos,
  puedeCambiarEstadoOrden,
  validarCambioEstadoOrden,
  validarEntregaOrden,
  type TrabajoOrden,
} from "../lib/ordenes-trabajo";

const trabajos: TrabajoOrden[] = [
  { id: "1", descripcion: "Distribución", estado: "listo_para_retirar" },
  { id: "2", descripcion: "Bomba de agua", estado: "reparacion" },
];

describe("reglas de órdenes de trabajo", () => {
  it("permite marcar lista para entregar una orden desde los estados operativos", () => {
    for (const estado of ["recibido", "diagnostico", "esperando_autorizacion", "reparacion", "esperando_repuestos", "pruebas", "completado"] as const) {
      expect(puedeCambiarEstadoOrden(estado, "listo_para_retirar")).toBe(true);
    }
    expect(puedeCambiarEstadoOrden("diagnostico", "reparacion")).toBe(true);
  });

  it("no permite modificar una orden ya entregada", () => {
    expect(puedeCambiarEstadoOrden("entregado", "reparacion")).toBe(false);
    expect(() => validarCambioEstadoOrden("entregado", "reparacion")).toThrow();
  });

  it("calcula el avance por trabajos individuales", () => {
    expect(calcularAvanceTrabajos(trabajos)).toEqual({
      total: 2,
      completados: 1,
      pendientes: 1,
      porcentaje: 50,
    });
  });

  it("no permite entregar si quedan trabajos pendientes", () => {
    expect(() => validarEntregaOrden("completado", trabajos)).toThrow(/trabajos sin completar/);
  });

  it("permite entregar cuando todos los trabajos están completados", () => {
    expect(() =>
      validarEntregaOrden("listo_para_retirar", trabajos.map((t) => ({ ...t, estado: "listo_para_retirar" as const }))),
    ).not.toThrow();
  });

  it("no permite entregar una orden que no esté completada", () => {
    expect(() => validarEntregaOrden("reparacion", [])).toThrow(/lista para retirar/);
  });
});
