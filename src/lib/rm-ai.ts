/**
 * Contratos y prompts seguros para R&M AI.
 * Este módulo no llama a ningún proveedor: el adaptador server-side se configura
 * aparte. No enviar identificadores ni datos personales del cliente al modelo.
 */
export type DatoMedido = { nombre: string; valor: string | number; unidad?: string; fuente: string };
export type PruebaDiagnostica = { prueba: string; resultado: string; observacion?: string };
export type ContextoDiagnostico = {
  rol: "dueno" | "mecanico";
  vehiculo?: { marca?: string; modelo?: string; anio?: number; motor?: string };
  sintomas: string;
  codigosDtc?: string[];
  datosMedidos?: DatoMedido[];
  pruebas?: PruebaDiagnostica[];
  notasTecnicas?: string;
};

const LIMITE_TEXTO = 4000;
const LIMITE_ITEMS = 30;

function textoSeguro(nombre: string, valor: string | undefined): string {
  const limpio = (valor ?? "").trim();
  if (limpio.length > LIMITE_TEXTO) throw new RangeError(`${nombre} supera el límite permitido`);
  return limpio;
}

export function normalizarCodigosDtc(codigos: string[] = []): string[] {
  if (codigos.length > LIMITE_ITEMS) throw new RangeError("Demasiados códigos DTC");
  return [...new Set(codigos.map((codigo) => codigo.trim().toUpperCase()).filter(Boolean))];
}

export function prepararContextoDiagnostico(contexto: ContextoDiagnostico) {
  const sintomas = textoSeguro("Los síntomas", contexto.sintomas);
  if (!sintomas) throw new Error("Describí los síntomas antes de consultar R&M AI");
  const datosMedidos = (contexto.datosMedidos ?? []).slice(0, LIMITE_ITEMS).map((dato) => ({
    nombre: textoSeguro("El nombre de la medición", dato.nombre),
    valor: String(dato.valor).slice(0, 120),
    unidad: dato.unidad?.slice(0, 40),
    fuente: textoSeguro("La fuente de medición", dato.fuente),
  }));
  const pruebas = (contexto.pruebas ?? []).slice(0, LIMITE_ITEMS).map((prueba) => ({
    prueba: textoSeguro("La prueba", prueba.prueba),
    resultado: textoSeguro("El resultado", prueba.resultado),
    observacion: textoSeguro("La observación", prueba.observacion),
  }));
  return {
    rol: contexto.rol,
    vehiculo: contexto.vehiculo ? {
      marca: contexto.vehiculo.marca?.slice(0, 80),
      modelo: contexto.vehiculo.modelo?.slice(0, 80),
      anio: contexto.vehiculo.anio,
      motor: contexto.vehiculo.motor?.slice(0, 80),
    } : undefined,
    sintomas,
    codigosDtc: normalizarCodigosDtc(contexto.codigosDtc),
    datosMedidos,
    pruebas,
    notasTecnicas: textoSeguro("Las notas técnicas", contexto.notasTecnicas),
  };
}

export function construirPromptDiagnostico(contexto: ContextoDiagnostico): { system: string; user: string } {
  const seguro = prepararContextoDiagnostico(contexto);
  return {
    system: [
      "Sos R&M AI, un asistente técnico interno de un taller automotor.",
      "Respondé en español argentino, claro y técnico, sin inventar mediciones ni datos.",
      "Separá explícitamente HECHOS MEDIDOS, HIPÓTESIS y PRÓXIMAS PRUEBAS.",
      "No presentes una hipótesis como diagnóstico confirmado. Indicá qué prueba puede confirmarla o descartarla.",
      "Si faltan datos, preguntá primero por las mediciones relevantes.",
      "Advertí riesgos de seguridad cuando corresponda y recomendá detener pruebas peligrosas.",
      "No inventes valores de torque, cableados, pinouts ni especificaciones del fabricante.",
      "No decidas garantías, no apruebes presupuestos, no fijes precios ni envíes mensajes.",
      "La decisión y cualquier intervención quedan siempre a cargo de una persona del taller.",
    ].join("\n"),
    user: JSON.stringify(seguro, null, 2),
  };
}

export function construirPromptBorradorPresupuesto(contexto: {
  trabajos: string[];
  repuestos: string[];
}): { system: string; user: string } {
  const trabajos = contexto.trabajos.map((item) => item.trim()).filter(Boolean).slice(0, LIMITE_ITEMS);
  const repuestos = contexto.repuestos.map((item) => item.trim()).filter(Boolean).slice(0, LIMITE_ITEMS);
  return {
    system: [
      "Sos R&M AI y preparás borradores de presupuestos para revisión del taller.",
      "No inventes precios, cantidades, impuestos, descuentos ni disponibilidad.",
      "No apruebes ni envíes el presupuesto. Marcá cualquier dato faltante.",
      "Separá mano de obra, repuestos y materiales; sugerí redacción clara para el cliente.",
    ].join("\n"),
    user: JSON.stringify({ trabajos, repuestos }, null, 2),
  };
}
