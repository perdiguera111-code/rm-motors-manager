import { describe, expect, it } from "vitest";
import { construirPromptDiagnostico, construirPromptBorradorPresupuesto, normalizarCodigosDtc, prepararContextoDiagnostico } from "../lib/rm-ai";

describe("contratos seguros de R&M AI", () => {
  it("separa hechos e hipótesis e impide decisiones autónomas", () => {
    const prompt = construirPromptDiagnostico({
      rol: "mecanico",
      vehiculo: { marca: "Toyota", modelo: "Etios", anio: 2018 },
      sintomas: "Falla en caliente y pierde potencia",
      codigosDtc: ["p0301", " P0171 ", "p0301"],
      datosMedidos: [{ nombre: "Presión de combustible", valor: 2.8, unidad: "bar", fuente: "Manómetro" }],
    });
    expect(prompt.system).toContain("HECHOS MEDIDOS");
    expect(prompt.system).toContain("HIPÓTESIS");
    expect(prompt.system).toContain("No decidas garantías");
    expect(prompt.user).toContain('"P0301"');
  });

  it("normaliza y deduplica códigos DTC", () => {
    expect(normalizarCodigosDtc(["p0301", " P0301", "u0100"])).toEqual(["P0301", "U0100"]);
  });

  it("rechaza consultas sin síntomas y textos excesivos", () => {
    expect(() => prepararContextoDiagnostico({ rol: "dueno", sintomas: " " })).toThrow(/síntomas/);
    expect(() => prepararContextoDiagnostico({ rol: "dueno", sintomas: "x".repeat(4001) })).toThrow(RangeError);
  });

  it("no asigna precios ni aprueba presupuestos", () => {
    const prompt = construirPromptBorradorPresupuesto({ trabajos: ["Cambio de embrague"], repuestos: ["Kit embrague"] });
    expect(prompt.system).toContain("No inventes precios");
    expect(prompt.system).toContain("No apruebes ni envíes");
  });
});
