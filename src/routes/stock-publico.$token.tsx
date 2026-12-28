import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, Droplets, LoaderCircle, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/stock-publico/$token")({
  head: () => ({ meta: [{ title: "Registro de fluidos · R&M Motors" }] }),
  component: StockPublicoPage,
});
type Empleado = { id: string; nombre: string; sucursal: string; sucursal_id: string };
type Envase = { id: string; producto: string; tipo: string; capacidad: number; restante: number; marca: string | null; color: string | null; identificador: string | null };
type DatosQR = { taller: string; empleados: Empleado[]; envases: Envase[] };

function StockPublicoPage() {
  const { token } = Route.useParams();
  const [envaseId, setEnvaseId] = useState("");
  const [litros, setLitros] = useState("");
  const [patente, setPatente] = useState("");
  const [empleadoId, setEmpleadoId] = useState("");
  const [confirmado, setConfirmado] = useState(false);
  const [resultado, setResultado] = useState<{ orden_vinculada?: boolean; patente_ambigua?: boolean; patente_informada?: boolean }>({});
  const datos = useQuery({
    queryKey: ["stock-qr-publico", token], retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("obtener_datos_qr_stock", { p_token: token });
      if (error) throw error;
      return data as unknown as DatosQR;
    },
  });
  const registrar = useMutation({
    mutationFn: async () => {
      const cantidad = Number(litros.replace(",", "."));
      const patenteNormalizada = patente.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (!envaseId) throw new Error("Elegí el envase del que se retiró el fluido.");
      if (!Number.isFinite(cantidad) || cantidad <= 0) throw new Error("Ingresá una cantidad de litros válida.");
      if (patenteNormalizada && (patenteNormalizada.length < 5 || patenteNormalizada.length > 10)) throw new Error("Revisá la patente.");
      if (!empleadoId) throw new Error("Seleccioná quién realizó la extracción.");
      const { data, error } = await supabase.rpc("registrar_despacho_stock_publico", {
        p_token: token, p_envase_id: envaseId, p_litros: cantidad,
        p_patente: patenteNormalizada, p_empleado_id: empleadoId || "",
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      setResultado(data as unknown as { orden_vinculada?: boolean; patente_ambigua?: boolean; patente_informada?: boolean });
      setConfirmado(true);
      setLitros(""); setPatente(""); setEnvaseId("");
      void datos.refetch();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo registrar la extracción"),
  });

  if (datos.isLoading) return <main className="grid min-h-screen place-items-center bg-background p-5"><div className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Cargando formulario seguro…</div></main>;
  if (datos.isError || !datos.data) return <main className="grid min-h-screen place-items-center bg-background p-5"><section className="w-full max-w-md space-y-3 rounded-2xl border bg-card p-6 text-center"><div className="mx-auto grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive"><ShieldCheck className="size-6" /></div><h1 className="text-xl font-bold">QR no disponible</h1><p className="text-sm text-muted-foreground">Este código no es válido o fue revocado por el taller. Pedí un QR actualizado.</p></section></main>;

  const info = datos.data;
  const envaseSeleccionado = info.envases.find((e) => e.id === envaseId);
  if (confirmado) return <main className="grid min-h-screen place-items-center bg-background p-5"><section className="w-full max-w-md space-y-4 rounded-2xl border bg-card p-6 text-center"><div className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-500/10 text-emerald-600"><CheckCircle2 className="size-8" /></div><h1 className="text-xl font-bold">Extracción registrada</h1><p className="text-sm text-muted-foreground">El movimiento quedó guardado y se actualizó el stock de {info.taller}. Los usuarios autorizados de la sucursal recibieron un aviso.</p><p className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">Este QR sigue activo: no se consume con una extracción ni vence. Podés usarlo todas las veces que haga falta.</p>
    {resultado.patente_ambigua ? <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-700">La patente coincide con más de un vehículo. Se registró la extracción, pero no se vinculó a una orden para evitar asignarla al vehículo equivocado.</p> : resultado.orden_vinculada ? <p className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-700">La extracción quedó vinculada a la orden más reciente de ese vehículo.</p> : resultado.patente_informada ? <p className="text-xs text-muted-foreground">No se encontró una orden asociada a esa patente; el movimiento quedó en el historial de stock.</p> : <p className="text-xs text-muted-foreground">La extracción se registró sin asociarla a un vehículo ni a una orden.</p>}
    <Button className="w-full" onClick={() => setConfirmado(false)}>Registrar otra extracción</Button></section></main>;

  return <main className="min-h-screen bg-muted/30 px-4 py-8"><div className="mx-auto max-w-lg space-y-5">
    <header className="space-y-2 text-center"><div className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground"><Droplets className="size-7" /></div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Registro de fluidos</p><h1 className="font-display text-2xl font-bold">{info.taller}</h1><p className="text-sm text-muted-foreground">Completá los datos de la extracción para actualizar el stock del taller.</p></header>
    <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm">
      <label className="block space-y-1.5 text-sm font-medium">Envase utilizado
        <select className="h-11 w-full rounded-md border bg-background px-3 font-normal" value={envaseId} onChange={(e) => setEnvaseId(e.target.value)}>
          <option value="">Seleccionar fluido / envase…</option>{info.envases.map((e) => <option key={e.id} value={e.id}>{e.producto} · {e.marca || "Sin marca"} · {e.identificador || e.tipo} ({Number(e.restante).toLocaleString("es-AR")} L disponibles)</option>)}
        </select>
      </label>
      {!info.envases.length && <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-700">No hay envases con litros disponibles para registrar una extracción.</p>}
      <label className="block space-y-1.5 text-sm font-medium">Cantidad retirada (litros)
        <Input type="number" inputMode="decimal" min="0.01" max={envaseSeleccionado?.restante} step="0.01" placeholder="Ej. 4.5" value={litros} onChange={(e) => setLitros(e.target.value)} />
        {envaseSeleccionado && <p className="text-xs text-muted-foreground">Disponible en el envase: {Number(envaseSeleccionado.restante).toLocaleString("es-AR")} L</p>}
      </label>
      <label className="block space-y-1.5 text-sm font-medium">Patente del vehículo (opcional)
        <Input placeholder="Ej. AB123CD" value={patente} onChange={(e) => setPatente(e.target.value.toUpperCase())} maxLength={10} />
      </label>
      <label className="block space-y-1.5 text-sm font-medium">Empleado responsable
        <select className="h-11 w-full rounded-md border bg-background px-3 font-normal" value={empleadoId} onChange={(e) => setEmpleadoId(e.target.value)}>
          <option value="">Seleccionar empleado…</option>{info.empleados.map((e) => <option key={e.id} value={e.id}>{e.nombre} · {e.sucursal}</option>)}
        </select>
      </label>
      {!info.empleados.length && <p className="text-xs text-muted-foreground">No hay empleados internos activos registrados en la organización.</p>}
      <Button className="w-full" size="lg" onClick={() => registrar.mutate()} disabled={registrar.isPending || !info.envases.length || !info.empleados.length}>
        {registrar.isPending ? <><LoaderCircle className="mr-2 size-4 animate-spin" />Guardando extracción…</> : "Guardar y enviar"}
      </Button>
      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground"><ShieldCheck className="size-3.5" />El stock se descuenta de esta sucursal; el empleado puede pertenecer a otra sucursal de la misma organización.</p>
    </section>
    <p className="text-center text-xs text-muted-foreground">R&M Motors Manager</p>
  </div></main>;
}
