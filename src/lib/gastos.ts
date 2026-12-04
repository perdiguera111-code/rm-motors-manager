/**
 * Resumen mensual de gastos del taller.
 * No reemplaza caja ni contabilidad: clasifica gastos registrados y separa
 * lo pagado de lo pendiente para el panel administrativo.
 */

export type CategoriaGasto =
  | "repuestos"
  | "insumos"
  | "servicios"
  | "alquiler"
  | "sueldos"
  | "impuestos"
  | "herramientas"
  | "mantenimiento"
  | "otros";

export interface GastoTaller {
  id: string;
  tallerId: string;
  fecha: string;
  concepto: string;
  categoria: CategoriaGasto;
  importe: number;
  pagado: boolean;
  anulado?: boolean;
}

export interface ResumenMensualGastos {
  periodo: string;
  totalRegistrado: number;
  totalPagado: number;
  totalPendiente: number;
  cantidadGastos: number;
  porCategoria: Partial<Record<CategoriaGasto, number>>;
}

const CATEGORIAS: readonly CategoriaGasto[] = [
  "repuestos", "insumos", "servicios", "alquiler", "sueldos",
  "impuestos", "herramientas", "mantenimiento", "otros",
];

const redondear = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100;

/** periodo debe tener formato YYYY-MM y se compara con la fecha local escrita en el registro. */
export function calcularResumenMensualGastos(
  tallerId: string,
  periodo: string,
  gastos: GastoTaller[],
): ResumenMensualGastos {
  if (!tallerId.trim()) throw new Error("El taller es obligatorio");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) throw new Error("El período debe tener formato YYYY-MM");

  const ids = new Set<string>();
  const delPeriodo = gastos.filter((gasto) => gasto.tallerId === tallerId && !gasto.anulado && gasto.fecha.slice(0, 7) === periodo);
  let totalPagado = 0;
  let totalPendiente = 0;
  const porCategoria: Partial<Record<CategoriaGasto, number>> = {};

  for (const gasto of delPeriodo) {
    if (!gasto.id.trim()) throw new Error("Cada gasto debe tener identificador");
    if (ids.has(gasto.id)) throw new Error("No puede repetirse el identificador de un gasto");
    ids.add(gasto.id);
    if (!gasto.concepto.trim()) throw new Error("El concepto del gasto es obligatorio");
    if (!Number.isFinite(Date.parse(gasto.fecha))) throw new Error("La fecha del gasto no es válida");
    if (!CATEGORIAS.includes(gasto.categoria)) throw new Error("La categoría del gasto no es válida");
    if (!Number.isFinite(gasto.importe) || gasto.importe < 0) throw new RangeError("El importe debe ser mayor o igual a cero");

    if (gasto.pagado) totalPagado += gasto.importe;
    else totalPendiente += gasto.importe;
    porCategoria[gasto.categoria] = (porCategoria[gasto.categoria] ?? 0) + gasto.importe;
  }

  totalPagado = redondear(totalPagado);
  totalPendiente = redondear(totalPendiente);
  for (const categoria of Object.keys(porCategoria) as CategoriaGasto[]) {
    porCategoria[categoria] = redondear(porCategoria[categoria] ?? 0);
  }

  return {
    periodo,
    totalRegistrado: redondear(totalPagado + totalPendiente),
    totalPagado,
    totalPendiente,
    cantidadGastos: delPeriodo.length,
    porCategoria,
  };
}
