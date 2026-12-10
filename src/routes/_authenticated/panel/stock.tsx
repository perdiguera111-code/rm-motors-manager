import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Package, Plus, Search, Pencil, Trash2, AlertTriangle, LoaderCircle, Save } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/panel/stock")({
  head: () => ({ meta: [{ title: "Stock · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: StockPage,
});

type Producto = { id: string; codigo: string | null; nombre: string; cantidad: number; stock_minimo: number; precio_costo: number; precio_venta: number };
type Formulario = { codigo: string; nombre: string; cantidad: string; stock_minimo: string; precio_costo: string; precio_venta: string };
const vacio: Formulario = { codigo: "", nombre: "", cantidad: "0", stock_minimo: "0", precio_costo: "0", precio_venta: "0" };
const money = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 });

function StockPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const qc = useQueryClient();
  const [form, setForm] = useState<Formulario>(vacio);
  const [editando, setEditando] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [soloBajo, setSoloBajo] = useState(false);
  const productos = useQuery({
    queryKey: ["stock-productos", taller?.id], enabled: !!taller?.id,
    queryFn: async (): Promise<Producto[]> => {
      const { data, error } = await supabase.from("stock_productos").select("*").eq("taller_id", taller!.id).order("nombre");
      if (error) throw error;
      return (data ?? []) as Producto[];
    },
  });
  const guardar = useMutation({
    mutationFn: async () => {
      const numero = (key: keyof Formulario) => Number(form[key].replace(",", "."));
      const cantidad = numero("cantidad"), minimo = numero("stock_minimo"), costo = numero("precio_costo"), venta = numero("precio_venta");
      if (!form.nombre.trim()) throw new Error("Ingresá el nombre del producto.");
      if ([cantidad, minimo, costo, venta].some(n => !Number.isFinite(n) || n < 0)) throw new Error("Las cantidades y los precios no pueden ser negativos.");
      const datos = { codigo: form.codigo.trim() || null, nombre: form.nombre.trim(), cantidad, stock_minimo: minimo, precio_costo: costo, precio_venta: venta };
      const result = editando
        ? await supabase.from("stock_productos").update(datos).eq("id", editando).eq("taller_id", taller!.id)
        : await supabase.from("stock_productos").insert({ ...datos, taller_id: taller!.id });
      if (result.error) throw result.error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["stock-productos", taller?.id] }); toast.success(editando ? "Producto actualizado" : "Producto agregado"); setForm(vacio); setEditando(null); },
    onError: error => toast.error(error instanceof Error ? error.message : "No se pudo guardar el producto"),
  });
  const eliminar = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("stock_productos").delete().eq("id", id).eq("taller_id", taller!.id); if (error) throw error; },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ["stock-productos", taller?.id] }); toast.success("Producto eliminado"); },
    onError: error => toast.error(error instanceof Error ? error.message : "No se pudo eliminar; puede estar vinculado a una orden"),
  });
  const lista = useMemo(() => productos.data ?? [], [productos.data]);
  const bajo = lista.filter(p => Number(p.cantidad) <= Number(p.stock_minimo));
  const filtrados = useMemo(() => lista.filter(p => (!soloBajo || Number(p.cantidad) <= Number(p.stock_minimo)) && (!busqueda.trim() || [p.nombre, p.codigo ?? ""].some(v => v.toLocaleLowerCase("es").includes(busqueda.trim().toLocaleLowerCase("es"))))), [lista, soloBajo, busqueda]);
  const editar = (p: Producto) => { setEditando(p.id); setForm({ codigo: p.codigo ?? "", nombre: p.nombre, cantidad: String(p.cantidad), stock_minimo: String(p.stock_minimo), precio_costo: String(p.precio_costo), precio_venta: String(p.precio_venta) }); };
  const cancelar = () => { setEditando(null); setForm(vacio); };
  const set = (key: keyof Formulario, value: string) => setForm(prev => ({ ...prev, [key]: value }));

  return <div className="space-y-5">
    <header><h1 className="font-display text-2xl font-bold">Stock</h1><p className="text-sm text-muted-foreground">Administrá repuestos e insumos, costos, precios y niveles mínimos.</p></header>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Productos registrados</p><p className="text-2xl font-bold">{lista.length}</p></div>
      <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Con stock bajo</p><p className="text-2xl font-bold text-amber-600">{bajo.length}</p></div>
      <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Valor de costo estimado</p><p className="text-xl font-bold">{money(lista.reduce((sum, p) => sum + Number(p.cantidad) * Number(p.precio_costo), 0))}</p></div>
    </div>
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="flex items-center gap-2 font-semibold">{editando ? <Pencil className="size-4"/> : <Plus className="size-4"/>}{editando ? "Editar producto" : "Agregar producto"}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="space-y-1 text-sm">Nombre<Input value={form.nombre} onChange={e => set("nombre", e.target.value)} placeholder="Ej. Filtro de aceite"/></label>
        <label className="space-y-1 text-sm">Código / SKU<Input value={form.codigo} onChange={e => set("codigo", e.target.value)} placeholder="Opcional"/></label>
        <label className="space-y-1 text-sm">Cantidad actual<Input type="number" min="0" step="0.01" value={form.cantidad} onChange={e => set("cantidad", e.target.value)}/></label>
        <label className="space-y-1 text-sm">Stock mínimo<Input type="number" min="0" step="0.01" value={form.stock_minimo} onChange={e => set("stock_minimo", e.target.value)}/></label>
        <label className="space-y-1 text-sm">Precio de costo (ARS)<Input type="number" min="0" step="0.01" value={form.precio_costo} onChange={e => set("precio_costo", e.target.value)}/></label>
        <label className="space-y-1 text-sm">Precio de venta (ARS)<Input type="number" min="0" step="0.01" value={form.precio_venta} onChange={e => set("precio_venta", e.target.value)}/></label>
      </div>
      <div className="flex flex-wrap gap-2"><Button disabled={guardar.isPending} onClick={() => guardar.mutate()}><Save className="size-4"/>{guardar.isPending ? "Guardando…" : editando ? "Guardar cambios" : "Agregar al stock"}</Button>{editando && <Button variant="outline" onClick={cancelar}>Cancelar</Button>}</div>
    </section>
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Inventario</h2><Button size="sm" variant={soloBajo ? "default" : "outline"} onClick={() => setSoloBajo(v => !v)}><AlertTriangle className="size-4"/> {soloBajo ? "Ver todo el stock" : "Ver stock bajo"}</Button></div>
      <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><Input className="pl-9" placeholder="Buscar por nombre o código…" value={busqueda} onChange={e => setBusqueda(e.target.value)}/></div>
      {productos.isLoading ? <div className="flex justify-center p-8"><LoaderCircle className="size-5 animate-spin"/></div> : productos.error ? <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">{String(productos.error)}</p> : filtrados.length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No hay productos que coincidan.</div> : <div className="grid gap-3 lg:grid-cols-2">{filtrados.map(p => {
        const alerta = Number(p.cantidad) <= Number(p.stock_minimo);
        return <article key={p.id} className="space-y-3 rounded-xl border bg-card p-4"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="truncate font-semibold">{p.nombre}</h3><p className="text-xs text-muted-foreground">{p.codigo || "Sin código"}</p></div><span className={alerta ? "rounded-full bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-700" : "rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-700"}>{alerta ? "Stock bajo" : "Disponible"}</span></div>
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4"><div><p className="text-xs text-muted-foreground">Cantidad</p><b>{Number(p.cantidad).toLocaleString("es-AR")}</b></div><div><p className="text-xs text-muted-foreground">Mínimo</p><b>{Number(p.stock_minimo).toLocaleString("es-AR")}</b></div><div><p className="text-xs text-muted-foreground">Costo</p><b>{money(Number(p.precio_costo))}</b></div><div><p className="text-xs text-muted-foreground">Venta</p><b>{money(Number(p.precio_venta))}</b></div></div>
          <div className="flex flex-wrap justify-end gap-2 border-t pt-2"><Button size="sm" variant="outline" onClick={() => editar(p)}><Pencil className="size-3.5"/> Editar</Button><Button size="sm" variant="ghost" disabled={eliminar.isPending} onClick={() => { if (window.confirm("¿Eliminar " + p.nombre + " del inventario?")) eliminar.mutate(p.id); }}><Trash2 className="size-3.5 text-destructive"/> Eliminar</Button></div>
        </article>;
      })}</div>}
    </section>
    <p className="text-xs text-muted-foreground"><Package className="mr-1 inline size-3"/> Los productos vinculados a órdenes no se pueden eliminar mientras exista esa relación; primero quitá la referencia en la orden.</p>
  </div>;
}
