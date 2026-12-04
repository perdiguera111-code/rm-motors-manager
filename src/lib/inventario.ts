/**
 * Núcleo puro de inventario para R&M Motors.
 * No persiste movimientos: la escritura y la autorización corresponden a Supabase/RLS.
 */

export type TipoMovimientoStock = "entrada" | "salida" | "ajuste";

export interface MovimientoStock {
  id: string;
  productoId: string;
  tipo: TipoMovimientoStock;
  cantidad: number;
  /** Obligatoria para entradas; opcional para salidas y ajustes. */
  costoUnitario?: number;
  fecha: string;
  motivo: string;
  anulado?: boolean;
}

export interface ProductoStock {
  id: string;
  nombre: string;
  stockInicial: number;
  stockMinimo: number;
  activo?: boolean;
}

export interface ResumenStock {
  productoId: string;
  nombre: string;
  stock: number;
  stockMinimo: number;
  bajoMinimo: boolean;
  movimientosAplicados: number;
}

const validarCantidad = (nombre: string, valor: number) => {
  if (!Number.isFinite(valor) || valor < 0) {
    throw new RangeError(`${nombre} debe ser un número mayor o igual a cero`);
  }
};

const requerido = (nombre: string, valor: string) => {
  const limpio = valor.trim();
  if (!limpio) throw new Error(`${nombre} es obligatorio`);
  return limpio;
};

/**
 * Calcula existencias en orden cronológico. Un ajuste representa el stock
 * físico contado y reemplaza el saldo anterior, no suma una diferencia.
 * Los movimientos anulados se conservan para auditoría pero no afectan stock.
 */
export function calcularStock(
  producto: ProductoStock,
  movimientos: MovimientoStock[],
): ResumenStock {
  requerido("El identificador del producto", producto.id);
  requerido("El nombre del producto", producto.nombre);
  validarCantidad("El stock inicial", producto.stockInicial);
  validarCantidad("El stock mínimo", producto.stockMinimo);

  const ids = new Set<string>();
  const relevantes = movimientos
    .filter((movimiento) => movimiento.productoId === producto.id && !movimiento.anulado)
    .map((movimiento) => {
      requerido("El identificador del movimiento", movimiento.id);
      requerido("El motivo del movimiento", movimiento.motivo);
      if (ids.has(movimiento.id)) throw new Error("No puede repetirse el identificador de un movimiento");
      ids.add(movimiento.id);
      if (!Number.isFinite(Date.parse(movimiento.fecha))) throw new Error("La fecha del movimiento no es válida");
      if (!["entrada", "salida", "ajuste"].includes(movimiento.tipo)) throw new Error("El tipo de movimiento no es válido");
      validarCantidad("La cantidad del movimiento", movimiento.cantidad);
      if (movimiento.tipo === "entrada" && movimiento.costoUnitario !== undefined) {
        validarCantidad("El costo unitario", movimiento.costoUnitario);
      }
      return movimiento;
    })
    .sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));

  let stock = producto.stockInicial;
  for (const movimiento of relevantes) {
    if (movimiento.tipo === "entrada") stock += movimiento.cantidad;
    if (movimiento.tipo === "salida") {
      if (movimiento.cantidad > stock) {
        throw new RangeError(`Stock insuficiente para el movimiento ${movimiento.id}`);
      }
      stock -= movimiento.cantidad;
    }
    if (movimiento.tipo === "ajuste") stock = movimiento.cantidad;
    stock = Math.round((stock + Number.EPSILON) * 1000) / 1000;
  }

  return {
    productoId: producto.id,
    nombre: producto.nombre.trim(),
    stock,
    stockMinimo: producto.stockMinimo,
    bajoMinimo: stock <= producto.stockMinimo,
    movimientosAplicados: relevantes.length,
  };
}

/** Devuelve sólo productos activos que requieren reposición, ordenados por urgencia. */
export function listarReposicion(
  productos: ProductoStock[],
  movimientos: MovimientoStock[],
): ResumenStock[] {
  return productos
    .filter((producto) => producto.activo !== false)
    .map((producto) => calcularStock(producto, movimientos))
    .filter((resumen) => resumen.bajoMinimo)
    .sort((a, b) => a.stock - b.stock || a.nombre.localeCompare(b.nombre, "es"));
}
