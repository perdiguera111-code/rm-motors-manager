import { describe, expect, it } from "vitest";
import { interpretarMensajeWhatsApp } from "@/lib/importar-whatsapp";

describe("interpretarMensajeWhatsApp", () => {
  it("separa títulos y viñetas de WhatsApp", () => {
    const items = interpretarMensajeWhatsApp(`*REPUESTOS*
- Kit distribución $120.000
• Bomba de agua $65.000

*MANO DE OBRA*
- Mano de obra $180.000

TOTAL: $365.000`);
    expect(items).toHaveLength(3);
    expect(items.map((item) => item.tipo)).toEqual(["repuesto", "repuesto", "mano_obra"]);
    expect(items.map((item) => item.precioUnitario)).toEqual([120000, 65000, 180000]);
  });

  it("interpreta texto simple, cantidades y miles abreviados", () => {
    const items = interpretarMensajeWhatsApp("2 x filtro aceite 12k\nCambio de aceite 35 mil\n");
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ cantidad: 2, precioUnitario: 12000, tipo: "insumo" });
    expect(items[1]).toMatchObject({ cantidad: 1, precioUnitario: 35000 });
  });

  it("ignora líneas sin importe y totales", () => {
    expect(interpretarMensajeWhatsApp("Cambio de distribución\nTOTAL $100.000")).toEqual([]);
  });
});
