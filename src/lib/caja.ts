/**
 * Cálculos puros de caja diaria.
 * Sólo el efectivo modifica el saldo físico; transferencias y tarjetas se informan
 * pero no se suman al dinero contado en el cajón.
 */

export type MedioCaja = "efectivo" | "transferencia" | "tarjeta" | "otro";
export type TipoMovimientoCaja = "ingreso" | "egreso";

export interface MovimientoCaja {
  id: string;
  tipo: TipoMovimientoCaja;
  medio: MedioCaja;
  monto: number;
  fecha: string;
  concepto: string;
  anulado?: boolean;
}

export interface ResultadoArqueoCaja {
  saldoInicial: number;
  ingresosEfectivo: number;
  egresosEfectivo: number;
  efectivoEsperado: number;
  efectivoContado: number | null;
  diferencia: number | null;
  totalNoEfectivo: number;
  cantidadMovimientos: number;
  estado: "abierta" | "cuadrada" | "sobrante" | "faltante";
}

function validarMonto(nombre: string, monto: number): void {
  if (!Number.isFinite(monto) || monto < 0) {
    throw new RangeError(`${nombre} debe ser un importe válido mayor o igual a cero`);
  }
}

/** Calcula el arqueo sin mutar movimientos. Un conteo null deja la caja abierta. */
export function calcularArqueoCaja(
  saldoInicial: number,
  movimientos: MovimientoCaja[],
  efectivoContado: number | null = null,
): ResultadoArqueoCaja {
  validarMonto("El saldo inicial", saldoInicial);
  if (efectivoContado !== null) validarMonto("El efectivo contado", efectivoContado);

  const ids = new Set<string>();
  let ingresosEfectivo = 0;
  let egresosEfectivo = 0;
  let totalNoEfectivo = 0;
  let cantidadMovimientos = 0;

  for (const movimiento of movimientos) {
    if (!movimiento.id.trim()) throw new Error("Cada movimiento debe tener identificador");
    if (ids.has(movimiento.id)) throw new Error("No puede repetirse el identificador de un movimiento");
    ids.add(movimiento.id);
    if (!movimiento.concepto.trim()) throw new Error("El concepto del movimiento es obligatorio");
    if (!Number.isFinite(Date.parse(movimiento.fecha))) throw new Error("La fecha del movimiento no es válida");
    if (!["ingreso", "egreso"].includes(movimiento.tipo)) throw new Error("El tipo de movimiento no es válido");
    if (!["efectivo", "transferencia", "tarjeta", "otro"].includes(movimiento.medio)) {
      throw new Error("El medio de pago no es válido");
    }
    validarMonto("El movimiento", movimiento.monto);
    if (movimiento.anulado) continue;
    cantidadMovimientos += 1;

    if (movimiento.medio !== "efectivo") {
      totalNoEfectivo += movimiento.tipo === "ingreso" ? movimiento.monto : -movimiento.monto;
    } else if (movimiento.tipo === "ingreso") {
      ingresosEfectivo += movimiento.monto;
    } else {
      egresosEfectivo += movimiento.monto;
    }
  }

  const redondear = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100;
  ingresosEfectivo = redondear(ingresosEfectivo);
  egresosEfectivo = redondear(egresosEfectivo);
  totalNoEfectivo = redondear(totalNoEfectivo);
  const efectivoEsperado = redondear(saldoInicial + ingresosEfectivo - egresosEfectivo);
  if (efectivoEsperado < 0) throw new RangeError("Los egresos en efectivo superan el dinero disponible");

  const diferencia = efectivoContado === null ? null : redondear(efectivoContado - efectivoEsperado);
  return {
    saldoInicial,
    ingresosEfectivo,
    egresosEfectivo,
    efectivoEsperado,
    efectivoContado,
    diferencia,
    totalNoEfectivo,
    cantidadMovimientos,
    estado: diferencia === null ? "abierta" : diferencia === 0 ? "cuadrada" : diferencia > 0 ? "sobrante" : "faltante",
  };
}
