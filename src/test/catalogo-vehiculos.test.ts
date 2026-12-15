import { describe, expect, it } from "vitest";
import { MARCAS_VEHICULOS, modelosDeMarca } from "../lib/catalogo-vehiculos";

describe("catálogo de vehículos", () => {
  it("incluye marcas habituales y Toyota", () => {
    expect(MARCAS_VEHICULOS).toContain("Toyota");
    expect(MARCAS_VEHICULOS).toContain("Volkswagen");
    expect(MARCAS_VEHICULOS).toContain("Peugeot");
  });

  it("devuelve modelos según marca sin depender de mayúsculas o acentos", () => {
    expect(modelosDeMarca("TOYOTA")).toContain("Hilux");
    expect(modelosDeMarca("Citroen")).toContain("C3");
    expect(modelosDeMarca("Mercedes Benz")).toContain("Sprinter");
  });

  it("permite marcas no catalogadas sin bloquear la carga manual", () => {
    expect(modelosDeMarca("Marca nueva")).toEqual([]);
  });
});
