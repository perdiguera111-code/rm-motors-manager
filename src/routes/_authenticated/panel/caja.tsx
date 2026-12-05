import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Movimiento = {
  id: string;
  tipo: string;
  concepto: string;
  monto: number;
  medio_pago: string | null;
  fecha: string;
};

const moneda = (valor: number) => valor.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 });

export const Route = createFileRoute("/_authenticated/panel/caja")({
  head: () => ({ meta: [{ title: "Caja · R&M Motors" }] }),
  component: CajaPage,
});

function CajaPage() {
  const qc = useQueryClient();
  const [tipo, setTipo] = useState<"ingreso" | "egreso">("ingreso");
  const [concepto, setConcepto] = useState("");
  const [monto, setMonto] = useState("");
  const [medio, setMedio] = useState("efectivo");
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));

  const movimientos = useQuery({
    queryKey: ["movimientos-caja"],
    queryFn: async () => {
      const { data, error } = await supabase.from("movimientos_caja").select("id,tipo,concepto,monto,medio_pago,fecha").order("fecha", { ascending: false }).limit(150);
      if (error) throw error;
      return (data ?? []) as Movimiento[];
    },
  });

  const guardar = useMutation({
    mutationFn: async () => {
      const valor = Number(monto);
      if (!concepto.trim()) throw new Error("Ingresá un concepto.");
      if (!Number.isFinite(valor) || valor <= 0) throw new Error("El monto debe ser mayor a cero.");
      const { error } = await supabase.from("movimientos_caja").insert({
        tipo, concepto: concepto.trim(), monto: valor, medio_pago: medio || null,
        fecha: new Date(`${fecha}T12:00:00`).toISOString(),
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setConcepto(""); setMonto("");
      await qc.invalidateQueries({ queryKey: ["movimientos-caja"] });
      toast.success("Movimiento registrado.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo registrar el movimiento."),
  });

  const resumen = useMemo(() => (movimientos.data ?? []).reduce((acc, item) => {
    const value = Number(item.monto) || 0;
    if (item.tipo === "ingreso") acc.ingresos += value;
    else acc.egresos += value;
    return acc;
  }, { ingresos: 0, egresos: 0 }), [movimientos.data]);

  return (
    <div className="space-y-6">
      <div><h1 className="font-display text-2xl font-bold">Caja</h1><p className="text-sm text-muted-foreground">Ingresos, egresos y saldo de los movimientos registrados.</p></div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Resumen titulo="Ingresos" valor={moneda(resumen.ingresos)} positivo />
        <Resumen titulo="Egresos" valor={moneda(resumen.egresos)} />
        <Resumen titulo="Saldo neto" valor={moneda(resumen.ingresos - resumen.egresos)} positivo={resumen.ingresos >= resumen.egresos} />
      </div>
      <section className="rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="mb-4 font-semibold">Registrar movimiento</h2>
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" onSubmit={(event) => { event.preventDefault(); guardar.mutate(); }}>
          <div className="space-y-1.5"><Label htmlFor="caja-tipo">Tipo</Label><select id="caja-tipo" value={tipo} onChange={(e) => setTipo(e.target.value as "ingreso" | "egreso")} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="ingreso">Ingreso</option><option value="egreso">Egreso</option></select></div>
          <div className="space-y-1.5"><Label htmlFor="caja-concepto">Concepto</Label><Input id="caja-concepto" required value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder="Ej. Mano de obra" /></div>
          <div className="space-y-1.5"><Label htmlFor="caja-monto">Monto ($)</Label><Input id="caja-monto" required type="number" min="0.01" step="0.01" value={monto} onChange={(e) => setMonto(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="caja-medio">Medio de pago</Label><select id="caja-medio" value={medio} onChange={(e) => setMedio(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="efectivo">Efectivo</option><option value="transferencia">Transferencia</option><option value="debito">Débito</option><option value="credito">Crédito</option><option value="otro">Otro</option></select></div>
          <div className="space-y-1.5"><Label htmlFor="caja-fecha">Fecha</Label><Input id="caja-fecha" type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
          <Button className="sm:col-span-2 lg:col-span-5" type="submit" disabled={guardar.isPending}>{guardar.isPending ? "Guardando…" : "Guardar movimiento"}</Button>
        </form>
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">Últimos movimientos</h2>
        {movimientos.isLoading ? <p className="text-sm text-muted-foreground">Cargando movimientos…</p> : movimientos.isError ? <p className="text-sm text-destructive">No se pudieron cargar los movimientos.</p> : (movimientos.data ?? []).length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Todavía no hay movimientos. Registrá el primero arriba.</div> : (
          <div className="overflow-hidden rounded-xl border bg-card">
            {(movimientos.data ?? []).map((item) => {
              const ingreso = item.tipo === "ingreso";
              return <div key={item.id} className="flex items-center justify-between gap-3 border-b p-3 last:border-0">
                <div className="flex min-w-0 items-center gap-3"><span className={`grid size-9 shrink-0 place-items-center rounded-full ${ingreso ? "bg-emerald-500/10 text-emerald-600" : "bg-destructive/10 text-destructive"}`}>{ingreso ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}</span><div className="min-w-0"><p className="truncate font-medium">{item.concepto}</p><p className="text-xs text-muted-foreground">{new Date(item.fecha).toLocaleDateString("es-AR")} · {item.medio_pago ?? "Sin medio indicado"}</p></div></div>
                <p className={`shrink-0 font-semibold tabular-nums ${ingreso ? "text-emerald-600" : "text-destructive"}`}>{ingreso ? "+" : "−"}{moneda(Number(item.monto))}</p>
              </div>;
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function Resumen({ titulo, valor, positivo }: { titulo: string; valor: string; positivo?: boolean }) {
  return <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">{titulo}</p><p className={`mt-1 text-xl font-bold tabular-nums ${positivo ? "text-emerald-600" : "text-foreground"}`}>{valor}</p></div>;
}
