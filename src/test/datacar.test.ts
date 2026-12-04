import { describe, expect, it, vi } from "vitest";
import {
  identificarVehiculoPorPatente,
  normalizarPatenteArgentina,
  normalizarRespuestaDatacar,
} from "../lib/datacar";

describe("identificación vehicular por DATACAR", () => {
  it("normaliza patentes argentinas quitando espacios y separadores", () => {
    expect(normalizarPatenteArgentina(" ab 123 cd ")).toBe("AB123CD");
    expect(normalizarPatenteArgentina("abc-123")).toBe("ABC123");
  });
  it("rechaza entradas vacías o con caracteres inválidos", () => {
    expect(() => normalizarPatenteArgentina("")).toThrow(/patente válida/);
    expect(() => normalizarPatenteArgentina("ABC_123")).toThrow(/patente válida/);
  });
  it("mapea el esquema de identificación publicado por DATACAR", () => {
    expect(normalizarRespuestaDatacar("AB123CD", {
      success: true, data: { id: { brand: "RENAULT", model: "KANGOO II", year: 2020, type: "FURGON" } }, balance: 99,
    }, "2026-12-04T12:00:00.000Z")).toEqual({
      patente: "AB123CD", marca: "RENAULT", modelo: "KANGOO II", anio: 2020, tipo: "FURGON",
      origen: null, fabricante: null, version: null, motor: null, combustible: null,
      proveedor: "datacar", consultadoEn: "2026-12-04T12:00:00.000Z",
    });
  });
  it("tolera campos opcionales ausentes y descarta años imposibles", () => {
    const ficha = normalizarRespuestaDatacar("ABC123", { success: true, data: { id: { brand: "  ", year: 1800 } } });
    expect(ficha.marca).toBeNull();
    expect(ficha.anio).toBeNull();
  });
  it("informa cuando el proveedor no identifica la patente", () => {
    expect(() => normalizarRespuestaDatacar("ABC123", { success: false, message: "Sin resultados" })).toThrow("Sin resultados");
    expect(() => normalizarRespuestaDatacar("ABC123", { success: true, data: {} })).toThrow(/no devolvió datos/);
  });
  it("usa un transporte de servidor y normaliza antes de devolver la ficha", async () => {
    const transporte = vi.fn().mockResolvedValue({ success: true, data: { id: { brand: "TOYOTA", model: "ETIOS", year: 2018 } } });
    const ficha = await identificarVehiculoPorPatente("ab123cd", transporte);
    expect(transporte).toHaveBeenCalledWith("AB123CD");
    expect(ficha.marca).toBe("TOYOTA");
    expect(ficha.patente).toBe("AB123CD");
  });
});
