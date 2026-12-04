import { describe, expect, it } from "vitest";
import { buscarDocumentosToyota, buscarDocumentosToyotaCompatibles, DOCUMENTOS_TOYOTA } from "../lib/biblioteca-toyota";

describe("biblioteca técnica Toyota", () => {
  it("incluye referencias Toyota relevantes para Argentina y Sudamérica", () => {
    expect(DOCUMENTOS_TOYOTA.some((item) => item.modelo === "Hilux")).toBe(true);
    expect(DOCUMENTOS_TOYOTA.some((item) => item.modelo === "Corolla")).toBe(true);
    expect(DOCUMENTOS_TOYOTA.some((item) => item.referencia === "N00076" && item.regiones.includes("Argentina"))).toBe(true);
    expect(DOCUMENTOS_TOYOTA.some((item) => item.referencia === "RM21K6E" && item.regiones.includes("Sudamérica"))).toBe(true);
  });

  it("busca sin distinguir mayúsculas ni acentos", () => {
    expect(buscarDocumentosToyota("hilux").length).toBeGreaterThan(0);
    expect(buscarDocumentosToyota("1kd-ftv").length).toBeGreaterThan(0);
    expect(buscarDocumentosToyota("kun26").length).toBeGreaterThan(0);
  });

  it("filtra por idioma y región", () => {
    expect(buscarDocumentosToyota("", "Español").every((item) => item.idioma === "Español")).toBe(true);
    expect(buscarDocumentosToyota("", "Todos", "Sudamérica").every((item) => item.regiones.includes("Sudamérica"))).toBe(true);
  });

  it("prioriza coincidencias exactas de motor y código de chasis", () => {
    const resultados = buscarDocumentosToyotaCompatibles({ modelo: "Hilux", anio: 2018, motor: "1GD-FTV", codigoModelo: "GUN126" });
    expect(resultados.length).toBeGreaterThan(0);
    expect(resultados[0]?.nivel).toBe("fuerte");
    expect(resultados[0]?.motivos.some((motivo) => motivo.includes("motor"))).toBe(true);
  });

  it("no devuelve candidatos sin datos de identificación", () => {
    expect(buscarDocumentosToyotaCompatibles({})).toEqual([]);
  });

  it("no inventa coincidencias para un código desconocido", () => {
    expect(buscarDocumentosToyota("motor-inexistente-xyz")).toEqual([]);
  });
});
