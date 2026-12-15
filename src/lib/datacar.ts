/**
 * Contrato y normalización de respuestas de DATACAR API.
 * No realiza HTTP ni lee secretos: el adaptador debe vivir exclusivamente
 * en servidor y usar el endpoint/formato confirmado por DATACAR.
 */
export interface VehiculoIdentificado {
  patente: string;
  marca: string | null;
  modelo: string | null;
  anio: number | null;
  tipo: string | null;
  origen: string | null;
  fabricante: string | null;
  version: string | null;
  motor: string | null;
  combustible: string | null;
  proveedor: "datacar";
  consultadoEn: string;
}
export interface RespuestaDatacar {
  success: boolean;
  data?: { id?: Record<string, unknown> };
  balance?: number;
  message?: string;
}
export type TransporteDatacar = (patente: string) => Promise<unknown>;

export function normalizarPatenteArgentina(valor: string): string {
  const patente = valor.trim().toUpperCase().replace(/[\s.-]/g, "");
  if (!/^[A-Z0-9]{5,9}$/.test(patente)) throw new Error("Ingresá una patente válida para consultar");
  return patente;
}
function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() ? valor.trim() : null;
}
function anioValido(valor: unknown): number | null {
  const anio = typeof valor === "number" ? valor : Number(valor);
  return Number.isInteger(anio) && anio >= 1886 && anio <= new Date().getFullYear() + 1 ? anio : null;
}

/** Convierte el esquema público documentado de DATACAR a la ficha interna de R&M. */
export function normalizarRespuestaDatacar(
  patenteIngresada: string,
  respuesta: unknown,
  consultadoEn = new Date().toISOString(),
): VehiculoIdentificado {
  const patente = normalizarPatenteArgentina(patenteIngresada);
  if (!respuesta || typeof respuesta !== "object") throw new Error("DATACAR devolvió una respuesta inválida");
  const payload = respuesta as RespuestaDatacar;
  if (payload.success !== true) throw new Error(payload.message || "DATACAR no pudo identificar esta patente");
  const id = payload.data?.id;
  if (!id || typeof id !== "object") throw new Error("DATACAR no devolvió datos de identificación para esta patente");
  return {
    patente, marca: texto(id["brand"]), modelo: texto(id["model"]), anio: anioValido(id["year"]),
    tipo: texto(id["type"]), origen: texto(id["origin"]), fabricante: texto(id["manufacturer"]),
    version: texto(id["version"]), motor: texto(id["engine"]), combustible: texto(id["fuel"]),
    proveedor: "datacar", consultadoEn,
  };
}

/** El transporte se inyecta desde backend; jamás conectar el navegador con la API key. */
export async function identificarVehiculoPorPatente(
  patenteIngresada: string,
  transporte: TransporteDatacar,
): Promise<VehiculoIdentificado> {
  const patente = normalizarPatenteArgentina(patenteIngresada);
  return normalizarRespuestaDatacar(patente, await transporte(patente));
}
