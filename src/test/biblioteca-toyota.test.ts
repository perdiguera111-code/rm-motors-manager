import { describe, expect, it } from "vitest";
import { buscarDocumentosToyota, DOCUMENTOS_TOYOTA } from "../lib/biblioteca-toyota";

describe("biblioteca técnica Toyota", () => {
  it("incluye referencias iniciales de Hilux y Corolla", () => {
    expect(DOCUMENTOS_TOYOTA.some((item) => item.modelo === "Hilux")).toBe(true);
    expect(DOCUMENTOS_TOYOTA.some((item) => item.modelo === "Corolla")).toBe(true);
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

  it("no inventa coincidencias para un código desconocido", () => {
    expect(buscarDocumentosToyota("motor-inexistente-xyz")).toEqual([]);
  });
});
