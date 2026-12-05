import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Package, Search, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Producto = { id: string; codigo: string | null; nombre: string; cantidad: number; stock_minimo: number; precio_costo: number; precio_venta: number };
const ars = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 });

export const Route = createFileRoute("/_authenticated/panel/stock")({
  head: () => ({ meta: [{ title: "Stock · R&M Motors" }] }),
  component: StockPage,
});

function StockPage() {
  const qc = useQueryClient();
  const [busqueda, setBusqueda] = useState("");
  const [nombre, setNombre] = useState("");
  const [codigo, setCodigo] = useState("");
  const [cantidad, setCantidad] = useState("0");
  const [minimo, setMinimo] = useState("0");
  const [costo, setCosto] = useState("0");
  const [venta, setVenta] = useState("0");

  const productos = useQuery({
    queryKey: ["stock-productos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("stock_productos").select("id,codigo,nombre,cantidad,stock_minimo,precio_costo,precio_venta").order("nombre");
      if (error) throw error;
      return (data ?? []) as Producto[];
    },
  });

  const crear = useMutation({
    mutationFn: async () => {
      if (!nombre.trim()) throw new Error("El nombre del producto es obligatorio.");
      const values = [cantidad, minimo, costo, venta].map(Number);
      if (values.some((n) => !Number.isFinite(n) || n < 0)) throw new Error("Las cantidades y precios no pueden ser negativos.");
      const { error } = await supabase.from("stock_productos").insert({ nombre: nombre.trim(), codigo: codigo.trim() || null, cantidad: values[0], stock_minimo: values[1], precio_costo: values[2], precio_venta: values[3] });
      if (error) throw error;
    },
    onSuccess: async () => { setNombre(""); setCodigo(""); setCantidad("0"); setMinimo("0"); setCosto("0"); setVenta("0"); await qc.invalidateQueries({ queryKey: ["stock-productos"] }); toast.success("Producto agregado al stock."); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo guardar el producto."),
  });

  const ajustar = useMutation({
    mutationFn: async ({ id, cantidad: nueva }: { id: string; cantidad: number }) => {
      if (!Number.isFinite(nueva) || nueva < 0) throw new Error("El stock no puede ser negativo.");
      const { error } = await supabase.from("stock_productos").update({ cantidad: nueva }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["stock-productos"] }),
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo actualizar el stock."),
  });

  const lista = useMemo(() => (productos.data ?? []).filter((p) => !busqueda || p.nombre.toLowerCase().includes(busqueda.toLowerCase()) || (p.codigo ?? "").toLowerCase().includes(busqueda.toLowerCase())), [productos.data, busqueda]);
  const bajoMinimo = (productos.data ?? []).filter((p) => Number(p.cantidad) <= Number(p.stock_minimo)).length;

  return (
    <div className="space-y-6">
      <div><h1 className="font-display text-2xl font-bold">Stock de repuestos e insumos</h1><p className="text-sm text-muted-foreground">Controlá existencias, mínimos y precios de tu taller.</p></div>
      {bajoMinimo > 0 && <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm"><TriangleAlert className="size-4 text-amber-600" /> {bajoMinimo} producto(s) en el mínimo o por debajo.</div>}
      <section className="rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="mb-4 font-semibold">Agregar producto</h2>
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e) => { e.preventDefault(); crear.mutate(); }}>
          <div className="space-y-1.5"><Label htmlFor="stock-nombre">Nombre *</Label><Input id="stock-nombre" required value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Filtro de aceite" /></div>
          <div className="space-y-1.5"><Label htmlFor="stock-codigo">Código / SKU</Label><Input id="stock-codigo" value={codigo} onChange={(e) => setCodigo(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="stock-cantidad">Cantidad inicial</Label><Input id="stock-cantidad" type="number" min="0" step="0.01" value={cantidad} onChange={(e) => setCantidad(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="stock-minimo">Stock mínimo</Label><Input id="stock-minimo" type="number" min="0" step="0.01" value={minimo} onChange={(e) => setMinimo(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="stock-costo">Precio de costo ($)</Label><Input id="stock-costo" type="number" min="0" step="0.01" value={costo} onChange={(e) => setCosto(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="stock-venta">Precio de venta ($)</Label><Input id="stock-venta" type="number" min="0" step="0.01" value={venta} onChange={(e) => setVenta(e.target.value)} /></div>
          <Button type="submit" disabled={crear.isPending} className="sm:col-span-2 lg:col-span-3">{crear.isPending ? "Guardando…" : "Agregar al stock"}</Button>
        </form>
      </section>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Productos ({productos.data?.length ?? 0})</h2><div className="relative w-full sm:max-w-xs"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar producto o código…" /></div></div>
        {productos.isLoading ? <p className="text-sm text-muted-foreground">Cargando stock…</p> : productos.isError ? <p className="text-sm text-destructive">No se pudo cargar el stock.</p> : lista.length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{productos.data?.length ? "No hay coincidencias." : "Todavía no cargaste productos."}</div> : (
          <div className="grid gap-3 md:grid-cols-2">
            {lista.map((p) => {
              const bajo = Number(p.cantidad) <= Number(p.stock_minimo);
              return <article key={p.id} className="rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold">{p.nombre}</p><p className="text-xs text-muted-foreground">{p.codigo || "Sin código"}</p></div>{bajo && <span className="rounded-full bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-700">Stock bajo</span>}</div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-sm"><div><p className="text-xs text-muted-foreground">Costo</p><p>{ars(Number(p.precio_costo))}</p></div><div><p className="text-xs text-muted-foreground">Venta</p><p>{ars(Number(p.precio_venta))}</p></div></div>
                <div className="mt-3 flex items-end gap-2 border-t pt-3"><div className="flex-1 space-y-1"><Label htmlFor={`qty-${p.id}`}>Existencia (mín. {Number(p.stock_minimo)})</Label><Input id={`qty-${p.id}`} type="number" min="0" step="0.01" defaultValue={Number(p.cantidad)} onBlur={(e) => { const n = Number(e.target.value); if (n !== Number(p.cantidad)) ajustar.mutate({ id: p.id, cantidad: n }); }} /></div><span className="pb-2 text-xs text-muted-foreground">Unidades</span></div>
              </article>;
            })}
          </div>
        )}
      </section>
    </div>
  );
}
