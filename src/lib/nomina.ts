export type EmpleadoNomina = {
  id: string;
  nombre: string;
  apellido: string | null;
  sueldo_mensual: number | null;
  frecuencia_pago: "mensual" | "quincenal" | "semanal" | "diario";
  fecha_ingreso: string | null;
};

export type HistorialSueldo = {
  empleado_id: string;
  sueldo_mensual: number;
  vigente_desde: string;
};

const fechaISO = (fecha: Date) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`;

export function calcularMedioAguinaldo(
  empleado: EmpleadoNomina,
  historial: HistorialSueldo[],
  fechaReferencia: string,
): number {
  const fecha = new Date(`${fechaReferencia}T12:00:00`);
  if (!Number.isFinite(fecha.getTime())) return 0;

  const anio = fecha.getFullYear();
  const segundoSemestre = fecha.getMonth() >= 6;
  const inicio = new Date(anio, segundoSemestre ? 6 : 0, 1, 12);
  const fin = new Date(anio, segundoSemestre ? 11 : 5, segundoSemestre ? 31 : 30, 12);
  const inicioISO = fechaISO(inicio);
  const finISO = fechaISO(fin);

  const historialCompleto = historial.filter((item) => item.empleado_id === empleado.id);
  const historialAplicable = historialCompleto.filter((item) => item.vigente_desde <= finISO);
  const anteriores = historialAplicable
    .filter((item) => item.vigente_desde < inicioISO)
    .sort((a, b) => b.vigente_desde.localeCompare(a.vigente_desde));
  const delSemestre = historialAplicable.filter((item) => item.vigente_desde >= inicioISO);

  const remuneraciones = [
    ...delSemestre.map((item) => Number(item.sueldo_mensual)),
    ...(anteriores.length ? [Number(anteriores[0]?.sueldo_mensual)] : []),
  ].filter((valor) => Number.isFinite(valor) && valor > 0);

  // Si nunca hubo historial, se usa el sueldo actual. Si todo el historial
  // empieza después del semestre, no se aplica un sueldo futuro a un período pasado.
  const remuneracionMayor = remuneraciones.length
    ? Math.max(...remuneraciones)
    : historialCompleto.length === 0
      ? Number(empleado.sueldo_mensual ?? 0)
      : 0;

  if (!Number.isFinite(remuneracionMayor) || remuneracionMayor <= 0) return 0;

  const ingreso = empleado.fecha_ingreso ? new Date(`${empleado.fecha_ingreso}T12:00:00`) : inicio;
  if (!Number.isFinite(ingreso.getTime()) || ingreso > fin) return 0;
  const desde = ingreso > inicio ? ingreso : inicio;
  const diasSemestre = Math.round((fin.getTime() - inicio.getTime()) / 86400000) + 1;
  const diasTrabajados = Math.round((fin.getTime() - desde.getTime()) / 86400000) + 1;
  const proporcional = remuneracionMayor * 0.5 * Math.min(1, diasTrabajados / diasSemestre);
  return Math.round(proporcional * 100) / 100;
}

export function calcularAguinaldoCompleto(
  empleado: EmpleadoNomina,
  historial: HistorialSueldo[],
  fechaReferencia: string,
): number {
  const anio = new Date(`${fechaReferencia}T12:00:00`).getFullYear();
  return calcularMedioAguinaldo(empleado, historial, `${anio}-06-30`)
    + calcularMedioAguinaldo(empleado, historial, `${anio}-12-31`);
}
