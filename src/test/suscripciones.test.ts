import { describe, expect, it } from "vitest";
import {
  calcularFinDeGracia,
  calcularPrecioMensualOrganizacion,
  evaluarAccesoTaller,
  obtenerPrecioCentavos,
  PRODUCTO_RM,
  validarConfiguracionComercial,
  type ConfiguracionComercial,
} from "../lib/suscripciones";

const config: ConfiguracionComercial = {
  moneda: "ARS",
  precioMensualCentavos: 20_000_000,
  precioDePorVidaCentavos: 100_000_000,
  sucursalesIncluidas: 3,
  precioSucursalAdicionalCentavos: 10_000_000,
  diasGracia: 5,
};

describe("producto único y suscripciones", () => {
  it("define un solo producto con todas las funciones", () => {
    expect(PRODUCTO_RM.codigo).toBe("rm-motors-manager-unico");
    expect(PRODUCTO_RM.funcionesIncluidas).toBe("todas");
  });

  it("usa el precio de la modalidad elegida sin crear niveles de funciones", () => {
    expect(obtenerPrecioCentavos("mensual", config)).toBe(20_000_000);
    expect(obtenerPrecioCentavos("de_por_vida", config)).toBe(100_000_000);
  });

  it("calcula el precio mensual por organización y sucursales activas", () => {
    expect(calcularPrecioMensualOrganizacion(1, config).totalCentavos).toBe(20_000_000);
    expect(calcularPrecioMensualOrganizacion(3, config).totalCentavos).toBe(20_000_000);
    expect(calcularPrecioMensualOrganizacion(4, config)).toMatchObject({
      sucursalesFacturadas: 4,
      sucursalesAdicionales: 1,
      precioBaseCentavos: 20_000_000,
      adicionalCentavos: 10_000_000,
      totalCentavos: 30_000_000,
    });
    expect(calcularPrecioMensualOrganizacion(5, config).totalCentavos).toBe(40_000_000);
  });

  it("rechaza una cantidad de sucursales fuera del rango permitido", () => {
    expect(() => calcularPrecioMensualOrganizacion(0, config)).toThrow("entre 1 y 100");
  });

  it("no permite activar cobros mientras falte configurar el precio", () => {
    expect(() => obtenerPrecioCentavos("mensual", { ...config, precioMensualCentavos: null }))
      .toThrow("todavía no fue configurado");
  });

  it("exige que la licencia de por vida sea más cara que un mes", () => {
    expect(() => validarConfiguracionComercial({
      ...config, precioDePorVidaCentavos: config.precioMensualCentavos,
    })).toThrow("debe costar más");
  });

  it("da acceso completo con licencia de por vida activa", () => {
    expect(evaluarAccesoTaller({
      modalidad: "de_por_vida",
      estado: "activa",
      licenciaDePorVidaOtorgadaEn: "2026-12-01T12:00:00.000Z",
    }, new Date("2040-01-01T00:00:00.000Z"))).toEqual({
      permitido: true, motivo: "licencia_permanente", funciones: "todas",
    });
  });

  it("mantiene acceso hasta el final del período ya pagado aunque se cancele", () => {
    expect(evaluarAccesoTaller({
      modalidad: "mensual", estado: "cancelada",
      periodoHasta: "2026-12-10T00:00:00.000Z",
    }, new Date("2026-12-05T00:00:00.000Z")).permitido).toBe(true);
  });

  it("mantiene todas las funciones durante la gracia y luego exige pago", () => {
    const suscripcion = {
      modalidad: "mensual" as const,
      estado: "pago_pendiente" as const,
      graciaHasta: "2026-12-10T00:00:00.000Z",
    };
    expect(evaluarAccesoTaller(suscripcion, new Date("2026-12-09T00:00:00.000Z")).funciones).toBe("todas");
    expect(evaluarAccesoTaller(suscripcion, new Date("2026-12-10T00:00:00.000Z")).permitido).toBe(false);
  });

  it("no mantiene acceso a una licencia revocada tras reembolso o contracargo confirmado", () => {
    expect(evaluarAccesoTaller({
      modalidad: "de_por_vida", estado: "revocada",
      licenciaDePorVidaOtorgadaEn: "2026-12-01T12:00:00.000Z",
    }).permitido).toBe(false);
  });

  it("calcula el período de gracia en UTC", () => {
    expect(calcularFinDeGracia(new Date("2026-12-04T12:00:00.000Z"), 5))
      .toBe("2026-12-09T12:00:00.000Z");
  });
});
