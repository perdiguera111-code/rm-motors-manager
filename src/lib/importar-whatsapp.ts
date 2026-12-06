export type TipoImportadoWhatsApp = "mano_obra" | "repuesto" | "insumo" | "tercerizado" | "otro";

export interface ConceptoWhatsApp {
  tipo: TipoImportadoWhatsApp;
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  confianza: "alta" | "media";
}

const encabezados: Array<[RegExp, TipoImportadoWhatsApp]> = [
  [/mano\s*(de\s*)?obra|m[oó]dulo|mec[aá]nica/i, "mano_obra"],
  [/repuesto|pieza|partes?/i, "repuesto"],
  [/insumo|material(es)?|lubricante|fluidos?/i, "insumo"],
  [/tercerizad|rectificaci[oó]n|electricista externo|torner[ií]a/i, "tercerizado"],
  [/otros? trabajos?|varios/i, "otro"],
];

function limpiarLinea(linea: string): string {
  return linea
    .replace(/\u200e|\u200f/g, "")
    .replace(/^\s*[>*•·▪▫‣–—-]+\s*/, "")
    .replace(/\*{1,2}|_{1,2}|~{1,2}/g, "")
    .trim();
}

function esEncabezado(linea: string): boolean {
  const s = limpiarLinea(linea).replace(/[:：]+$/, "").trim();
  if (!s || s.length > 55 || /[0-9$]/.test(s)) return false;
  return encabezados.some(([regex]) => regex.test(s)) ||
    (/^[A-ZÁÉÍÓÚÜÑ\s]{3,}$/.test(s) && !/\d/.test(s));
}

function parsearImporte(raw: string): number | null {
  let s = raw.toLowerCase().replace(/\$/g, "").replace(/\s/g, "").replace(/ars/gi, "");
  const mil = /mil$/.test(s);
  const k = /k$/.test(s);
  s = s.replace(/(mil|k)$/, "");
  if (!s || !/[0-9]/.test(s)) return null;

  if (s.includes(".") && s.includes(",")) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".")
      ? s.replace(/\./g, "").replace(",", ".")
      : s.replace(/,/g, "");
  } else if (s.includes(",")) {
    const partes = s.split(",");
    s = partes.length === 2 && partes[1].length <= 2
      ? s.replace(",", ".")
      : s.replace(/,/g, "");
  } else if (s.includes(".")) {
    const partes = s.split(".");
    s = partes.length === 2 && partes[1].length <= 2
      ? s
      : s.replace(/\./g, "");
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return n * (mil || k ? 1000 : 1);
}

function inferirTipo(texto: string, actual: TipoImportadoWhatsApp): TipoImportadoWhatsApp {
  if (/mano\s*(de\s*)?obra|reparaci[oó]n|diagn[oó]stico|service|cambio de|reemplazo de/i.test(texto)) return "mano_obra";
  if (/aceite|refrigerante|l[ií]quido|grasa|sellador|silicona|limpiador/i.test(texto)) return "insumo";
  if (/kit|correa|bomba|filtro|buj[ií]a|pastilla|disco|rulem[aá]n|embrague|amortiguador|repuesto/i.test(texto)) return "repuesto";
  return actual;
}

/** Convierte texto copiado de WhatsApp en conceptos revisables; nunca guarda datos por sí solo. */
export function interpretarMensajeWhatsApp(texto: string): ConceptoWhatsApp[] {
  const resultado: ConceptoWhatsApp[] = [];
  let tipoActual: TipoImportadoWhatsApp = "otro";

  for (const original of texto.split(/\r?\n/)) {
    const linea = limpiarLinea(original);
    if (!linea || esEncabezado(linea)) {
      const encabezado = encabezados.find(([regex]) => regex.test(linea));
      if (encabezado) tipoActual = encabezado[1];
      continue;
    }

    const totalLine = /^(total|subtotal|importe|presupuesto)\b/i.test(linea);
    if (totalLine) continue;

    const match = linea.match(/(?:\$\s*)?([0-9][0-9.,]*(?:\s*(?:mil|k))?)\s*$/i);
    if (!match) continue;
    const precio = parsearImporte(match[1]);
    if (precio === null) continue;

    let descripcion = linea.slice(0, match.index).replace(/[\s:–—-]+$/, "").trim();
    if (!descripcion) continue;

    let cantidad = 1;
    const cantidadMatch = descripcion.match(/^(\d+(?:[.,]\d+)?)\s*(?:x|un(?:idad(?:es)?)?)\s+/i);
    if (cantidadMatch) {
      cantidad = Number(cantidadMatch[1].replace(",", "."));
      descripcion = descripcion.slice(cantidadMatch[0].length).trim();
    }
    if (!descripcion || !Number.isFinite(cantidad) || cantidad <= 0) continue;

    const tipo = inferirTipo(descripcion, tipoActual);
    resultado.push({
      tipo,
      descripcion: descripcion.slice(0, 180),
      cantidad,
      precioUnitario: precio,
      confianza: /\$|mil|k/i.test(match[0]) ? "alta" : "media",
    });
  }
  return resultado;
}
