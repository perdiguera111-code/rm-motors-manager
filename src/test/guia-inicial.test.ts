import { describe, expect, it } from "vitest";
import { guiaCompletadaParaTaller, metadataConGuiaCompletada } from "../lib/guia-inicial";

describe("guía inicial por usuario y taller", () => {
  it("no considera completada una guía sin metadatos o sin taller", () => {
    expect(guiaCompletadaParaTaller(null, "taller-1")).toBe(false);
    expect(guiaCompletadaParaTaller({}, "")).toBe(false);
  });

  it("detecta que el usuario ya completó la guía de ese taller", () => {
    expect(guiaCompletadaParaTaller({
      rm_onboarding_v1_completed_workshops: ["taller-1"],
    }, "taller-1")).toBe(true);
  });

  it("mantiene separada la finalización de cada taller", () => {
    const metadata = { rm_onboarding_v1_completed_workshops: ["taller-1"] };
    expect(guiaCompletadaParaTaller(metadata, "taller-2")).toBe(false);
  });

  it("marca el taller como completado sin borrar otros metadatos", () => {
    const metadata = metadataConGuiaCompletada({ nombre: "Cristian", otro: true }, "taller-1");
    expect(metadata["nombre"]).toBe("Cristian");
    expect(metadata["otro"]).toBe(true);
    expect(guiaCompletadaParaTaller(metadata, "taller-1")).toBe(true);
  });

  it("no duplica el identificador al guardar dos veces", () => {
    const metadata = metadataConGuiaCompletada({
      rm_onboarding_v1_completed_workshops: ["taller-1"],
    }, "taller-1");
    expect(metadata["rm_onboarding_v1_completed_workshops"]).toEqual(["taller-1"]);
  });
});
