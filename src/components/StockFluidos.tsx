import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { AlertTriangle, Check, Copy, Droplets, ExternalLink, LoaderCircle, Plus, QrCode, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Producto = { id: string; nombre: string; cantidad: number };
type Envase = {
  id: string; producto_id: string; tipo_envase: string; capacidad_litros: number;
  litros_restantes: number; marca: string | null; color: string | null;
  identificador: string | null; stock_productos?: { nombre: string } | null;
};
type EmpleadoFluido = { id: string; nombre: string; apellido: string | null };
type Aviso = { id: string; titulo: string; mensaje: string; created_at: string; leido_en: string | null };
const fmt = (n: number) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 2 });
const fecha = (s: string) => new Date(s).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });

export function StockFluidos({ tallerId }: { tallerId: string }) {
  const qc = useQueryClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;
  const [productoId, setProductoId] = useState("");
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [tipo, setTipo] = useState("tambor");
  const [capacidad, setCapacidad] = useState("200");
  const [inicial, setInicial] = useState("200");
  const [marca, setMarca] = useState("");
  const [color, setColor] = useState("");
  const [identificador, setIdentificador] = useState("");
  const [qrUrl, setQrUrl] = useState("");
  const [envaseAccionId, setEnvaseAccionId] = useState<string | null>(null);
  const [accionEnvase, setAccionEnvase] = useState<"entrada" | "ajuste">("entrada");
  const [litrosAccion, setLitrosAccion] = useState("");
  const [motivoAccion, setMotivoAccion] = useState("");
  const [empleadoAccionId, setEmpleadoAccionId] = useState("");

  const productos = useQuery({
    queryKey: ["stock-fluidos-productos", tallerId],
    queryFn: async () => {
      const { data, error } = await supabase.from("stock_productos").select("id,nombre,cantidad").eq("taller_id", tallerId).order("nombre");
      if (error) throw error;
      return (data ?? []) as Producto[];
    },
  });
  const empleados = useQuery({
    queryKey: ["empleados-stock-fluidos", tallerId],
    queryFn: async (): Promise<EmpleadoFluido[]> => {
      const { data, error } = await db.from("empleados_taller").select("id,nombre,apellido").eq("taller_id", tallerId).eq("activo", true).order("nombre");
      if (error) throw error;
      return data ?? [];
    },
  });
  const estadoQr = useQuery({
    queryKey: ["stock-qr-activo", tallerId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("estado_qr_stock_publico");
      if (error) throw error;
      return data;
    },
  });
  const envases = useQuery({
    queryKey: ["stock-envases", tallerId],
    refetchInterval: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("stock_envases")
        .select("id,producto_id,tipo_envase,capacidad_litros,litros_restantes,marca,color,identificador,stock_productos(nombre)")
        .eq("taller_id", tallerId).eq("activo", true).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Envase[];
    },
  });
  const avisos = useQuery({
    queryKey: ["avisos-stock-fluidos", tallerId], refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("avisos_stock_fluidos")
        .select("id,titulo,mensaje,created_at,leido_en").eq("taller_id", tallerId)
        .order("created_at", { ascending: false }).limit(12);
      if (error) throw error;
      return (data ?? []) as Aviso[];
    },
  });
  const crearEnvase = useMutation({
    mutationFn: async () => {
      const cap = Number(capacidad.replace(",", ".")), inicio = Number(inicial.replace(",", "."));
      if (!productoId && nuevoNombre.trim().length < 2) throw new Error("Ingresá el nombre del fluido nuevo o elegí uno existente.");
      if (!Number.isFinite(cap) || cap <= 0 || cap > 2000) throw new Error("La capacidad debe ser mayor a 0 y no superar 2.000 litros.");
      if (!Number.isFinite(inicio) || inicio < 0 || inicio > cap) throw new Error("Los litros iniciales no pueden superar la capacidad.");
      if (productoId) {
        const { error } = await supabase.rpc("crear_envase_stock", {
          p_producto_id: productoId, p_tipo_envase: tipo, p_capacidad_litros: cap,
          p_litros_iniciales: inicio, p_marca: marca, p_color: color, p_identificador: identificador,
        });
        if (error) throw error;
      } else {
        const { error } = await db.rpc("crear_fluido_y_envase", {
          p_nombre: nuevoNombre.trim(), p_tipo_envase: tipo, p_capacidad_litros: cap,
          p_litros_iniciales: inicio, p_marca: marca, p_color: color, p_identificador: identificador,
        });
        if (error) throw error;
      }
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["stock-envases", tallerId] }),
        qc.invalidateQueries({ queryKey: ["stock-fluidos-productos", tallerId] }),
        qc.invalidateQueries({ queryKey: ["stock-productos", tallerId] }),
        qc.invalidateQueries({ queryKey: ["stock-movimientos", tallerId] }),
      ]);
      toast.success(productoId ? "Tacho agregado al fluido existente." : "Fluido y primer tacho agregados al stock.");
      setProductoId(""); setNuevoNombre(""); setMarca(""); setColor(""); setIdentificador("");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo crear el envase"),
  });
  const eliminarEnvase = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("stock_envases").delete().eq("id", id).eq("taller_id", tallerId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["stock-envases", tallerId] }),
    onError: () => toast.error("Solo podés retirar envases vacíos."),
  });
  const movimientoEnvase = useMutation({
    mutationFn: async () => {
      const litros = Number(litrosAccion.replace(",", "."));
      if (!envaseAccionId) throw new Error("Seleccioná un recipiente.");
      if (!Number.isFinite(litros) || litros < 0 || (accionEnvase === "entrada" && litros <= 0)) throw new Error("Ingresá una cantidad válida de litros.");
      if (motivoAccion.trim().length < 3) throw new Error("Indicá un motivo de al menos 3 caracteres.");
      if (!empleadoAccionId || !(empleados.data ?? []).some((e) => e.id === empleadoAccionId)) throw new Error("Seleccioná el empleado responsable.");
      const { error } = await db.rpc("registrar_movimiento_envase_stock", {
        p_envase_id: envaseAccionId, p_operacion: accionEnvase,
        p_litros: litros, p_motivo: motivoAccion.trim(), p_empleado_id: empleadoAccionId,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["stock-envases", tallerId] }),
        qc.invalidateQueries({ queryKey: ["stock-fluidos-productos", tallerId] }),
        qc.invalidateQueries({ queryKey: ["stock-productos", tallerId] }),
        qc.invalidateQueries({ queryKey: ["stock-movimientos", tallerId] }),
      ]);
      toast.success(accionEnvase === "entrada" ? "Recarga registrada y nivel actualizado." : "Nivel ajustado y movimiento auditado.");
      setEnvaseAccionId(null); setLitrosAccion(""); setMotivoAccion(""); setEmpleadoAccionId("");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo actualizar el recipiente."),
  });
  const generarQr = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("crear_qr_stock_publico");
      if (error) throw error;
      return window.location.origin + "/stock-publico/" + data;
    },
    onSuccess: async (url) => {
      setQrUrl(url);
      await qc.invalidateQueries({ queryKey: ["stock-qr-activo", tallerId] });
      toast.success("QR de esta sucursal generado");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo generar el QR"),
  });
  const revocarQr = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("revocar_qr_stock_publico");
      if (error) throw error;
    },
    onSuccess: async () => {
      setQrUrl("");
      await qc.invalidateQueries({ queryKey: ["stock-qr-activo", tallerId] });
      toast.success("QR revocado");
    },
    onError: () => toast.error("No se pudo revocar el QR"),
  });
  const marcarLeido = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("avisos_stock_fluidos").update({ leido_en: new Date().toISOString() }).eq("id", id).eq("taller_id", tallerId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["avisos-stock-fluidos", tallerId] }),
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo marcar el aviso como leído."),
  });
  const lista = useMemo(() => envases.data ?? [], [envases.data]);
  const sinLeer = (avisos.data ?? []).filter((a) => !a.leido_en).length;

  return <section className="space-y-5 rounded-xl border bg-card p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-center gap-2">
        <div className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><Droplets className="size-5" /></div>
        <div><h2 className="text-lg font-bold">Fluidos y envases</h2><p className="text-sm text-muted-foreground">Control individual de tambores, bidones y recipientes.</p></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => generarQr.mutate()} disabled={generarQr.isPending}>
          <QrCode className="mr-2 size-4" />{generarQr.isPending ? "Generando…" : estadoQr.data ? "Renovar QR" : "Generar QR"}
        </Button>
        {estadoQr.data && <Button variant="ghost" onClick={() => revocarQr.mutate()} disabled={revocarQr.isPending}>Revocar QR</Button>}
      </div>
    </div>
    {estadoQr.data && !qrUrl && <p className="rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">Esta sucursal ya tiene un QR activo, pero el enlace anterior no se puede recuperar por seguridad. Si necesitás imprimirlo, renovalo; el código anterior dejará de funcionar.</p>}
    {qrUrl && <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed p-4 sm:flex-row">
      <div className="rounded-lg bg-white p-3"><QRCodeSVG value={qrUrl} size={148} level="H" includeMargin /></div>
      <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
        <p className="font-semibold">QR público de esta sucursal</p>
        <p className="text-xs text-muted-foreground">Permite registrar extracciones, sin mostrar datos privados del taller.</p>
        <p className="break-all text-xs text-muted-foreground">{qrUrl}</p>
        <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
          <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(qrUrl); toast.success("Enlace copiado"); }}><Copy className="mr-1.5 size-3.5" />Copiar enlace</Button>
          <Button size="sm" variant="outline" onClick={() => window.open(qrUrl, "_blank", "noopener,noreferrer")}><ExternalLink className="mr-1.5 size-3.5" />Abrir formulario</Button>
        </div>
      </div>
    </div>}
    <div className="space-y-3 rounded-lg bg-muted/30 p-3">
      <h3 className="font-semibold">Agregar fluido o tacho</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-sm lg:col-span-2">Fluido existente (opcional)
          <select className="h-10 w-full rounded-md border bg-background px-3" value={productoId} onChange={(e) => setProductoId(e.target.value)}>
            <option value="">Crear un fluido nuevo…</option>{(productos.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </label>
        {!productoId && <label className="space-y-1 text-sm lg:col-span-2">Nombre del fluido / viscosidad
          <Input value={nuevoNombre} onChange={(e) => setNuevoNombre(e.target.value)} placeholder="Ej. Aceite motor 10W-40, ATF, hidráulico…" />
        </label>}
        <label className="space-y-1 text-sm">Tipo de recipiente
          <select className="h-10 w-full rounded-md border bg-background px-3" value={tipo} onChange={(e) => { const v = e.target.value; setTipo(v); if (v === "tambor") { setCapacidad("200"); setInicial("200"); } else if (v === "bidon") { setCapacidad("20"); setInicial("20"); } }}>
            <option value="tambor">Tambor</option><option value="bidon">Bidón</option><option value="otro">Otro</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">Capacidad (L)<Input type="number" min="0.01" max="2000" step="0.01" value={capacidad} onChange={(e) => setCapacidad(e.target.value)} /></label>
        <label className="space-y-1 text-sm">Litros iniciales<Input type="number" min="0" step="0.01" value={inicial} onChange={(e) => setInicial(e.target.value)} /></label>
        <label className="space-y-1 text-sm">Marca<Input value={marca} onChange={(e) => setMarca(e.target.value)} placeholder="Ej. YPF" /></label>
        <label className="space-y-1 text-sm">Color / identificación<Input value={color} onChange={(e) => setColor(e.target.value)} placeholder="Ej. azul" /></label>
        <label className="space-y-1 text-sm">Etiqueta personalizada<Input value={identificador} onChange={(e) => setIdentificador(e.target.value)} placeholder="Ej. 10w40 YPF 1" /></label>
      </div>
      <Button onClick={() => crearEnvase.mutate()} disabled={crearEnvase.isPending || (!productoId && nuevoNombre.trim().length < 2)}><Plus className="mr-2 size-4" />{crearEnvase.isPending ? "Guardando…" : productoId ? "Agregar otro tacho" : "Agregar fluido y primer tacho"}</Button>
    </div>
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Envases registrados</h3><span className="text-xs text-muted-foreground">{lista.length} recipientes</span></div>
      {envases.isLoading ? <div className="flex items-center gap-2 py-5 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Cargando envases…</div>
      : envases.error ? <div className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><p className="font-semibold">No se pudieron cargar los envases.</p><p className="break-words">{envases.error instanceof Error ? envases.error.message : JSON.stringify(envases.error)}</p></div>
      : lista.length === 0 ? <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">Todavía no hay envases. Agregá un tambor, bidón u otro recipiente.</p>
      : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{lista.map((e) => {
        const restante = Number(e.litros_restantes), cap = Number(e.capacidad_litros);
        const pct = cap > 0 ? Math.max(0, Math.min(100, restante / cap * 100)) : 0;
        return <article key={e.id} className="space-y-3 rounded-xl border p-3">
          <div className="flex items-start gap-3">
            <div className="grid size-16 shrink-0 place-items-center rounded-lg bg-muted"><div className={e.tipo_envase === "tambor" ? "h-12 w-8 rounded-md border-2 border-muted-foreground/50 bg-gradient-to-r from-muted-foreground/20 via-muted-foreground/5 to-muted-foreground/20" : e.tipo_envase === "bidon" ? "h-10 w-8 rounded-b-lg rounded-t-md border-2 border-muted-foreground/50 bg-muted-foreground/10" : "h-10 w-10 rounded-lg border-2 border-muted-foreground/50 bg-muted-foreground/10"} /></div>
            <div className="min-w-0 flex-1"><p className="font-semibold">{e.stock_productos?.nombre ?? "Fluido"}</p><p className="text-xs text-muted-foreground">{e.tipo_envase === "tambor" ? "Tambor" : e.tipo_envase === "bidon" ? "Bidón" : "Otro"} · {e.marca || "Sin marca"}</p><p className="text-xs text-muted-foreground">{[e.color, e.identificador].filter(Boolean).join(" · ") || "Sin etiqueta"}</p></div>
            <Button size="icon" variant="ghost" aria-label="Retirar envase vacío" disabled={restante > 0} onClick={() => eliminarEnvase.mutate(e.id)}><Trash2 className="size-4" /></Button>
          </div>
          <div className="space-y-1.5"><div className="flex items-end justify-between"><span className="text-xs text-muted-foreground">Contenido restante</span><strong className="tabular-nums">{fmt(restante)} / {fmt(cap)} L</strong></div><div className="h-2.5 overflow-hidden rounded-full bg-muted"><div className={pct <= 20 ? "h-full rounded-full bg-amber-500 transition-all" : "h-full rounded-full bg-primary transition-all"} style={{ width: pct + "%" }} /></div><p className="text-right text-xs text-muted-foreground">{Math.round(pct)}% disponible</p>{pct <= 20 && <p className="flex items-center gap-1 text-xs font-semibold text-amber-700"><AlertTriangle className="size-3.5" /> Nivel bajo: programá una recarga.</p>}</div>
          <div className="flex flex-wrap gap-2 border-t pt-2">
            <Button size="sm" variant="outline" disabled={restante >= cap} onClick={() => { setEnvaseAccionId(e.id); setAccionEnvase("entrada"); setLitrosAccion(""); setMotivoAccion(""); setEmpleadoAccionId(""); }}>Cargar litros</Button>
            <Button size="sm" variant="outline" onClick={() => { setEnvaseAccionId(e.id); setAccionEnvase("ajuste"); setLitrosAccion(String(restante)); setMotivoAccion(""); setEmpleadoAccionId(""); }}>Ajustar nivel</Button>
          </div>
          {envaseAccionId === e.id && <div className="space-y-2 rounded-lg bg-muted/40 p-3">
            <p className="text-sm font-semibold">{accionEnvase === "entrada" ? "Recargar recipiente" : "Ajustar litros existentes"}</p>
            <label className="block space-y-1 text-xs">{accionEnvase === "entrada" ? "Litros que ingresan" : "Nuevo nivel total (L)"}
              <Input type="number" min={accionEnvase === "entrada" ? "0.01" : "0"} max={accionEnvase === "entrada" ? Math.max(0, cap - restante) : cap} step="0.01" value={litrosAccion} onChange={(event) => setLitrosAccion(event.target.value)} placeholder={accionEnvase === "entrada" ? "Ej. 20" : String(cap)} />
              <span className="text-muted-foreground">{accionEnvase === "entrada" ? "Capacidad disponible: " + fmt(Math.max(0, cap - restante)) + " L" : "El nivel final debe estar entre 0 y " + fmt(cap) + " L."}</span>
            </label>
            <label className="block space-y-1 text-xs">Empleado responsable
              <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={empleadoAccionId} onChange={(event) => setEmpleadoAccionId(event.target.value)}><option value="">Seleccionar empleado…</option>{(empleados.data ?? []).map((empleado) => <option key={empleado.id} value={empleado.id}>{[empleado.nombre, empleado.apellido].filter(Boolean).join(" ")}</option>)}</select>
            </label>
            <label className="block space-y-1 text-xs">Motivo del movimiento
              <Input value={motivoAccion} onChange={(event) => setMotivoAccion(event.target.value)} placeholder={accionEnvase === "entrada" ? "Ej. Recarga de tambor" : "Ej. Corrección de medición"} />
            </label>
            <div className="flex gap-2"><Button size="sm" disabled={movimientoEnvase.isPending || !empleadoAccionId} onClick={() => movimientoEnvase.mutate()}>{movimientoEnvase.isPending ? "Guardando…" : "Guardar movimiento"}</Button><Button size="sm" variant="ghost" onClick={() => { setEnvaseAccionId(null); setLitrosAccion(""); setMotivoAccion(""); }}>Cancelar</Button></div>
          </div>}
        </article>;
      })}</div>}
    </div>
    <div className="space-y-2 border-t pt-4">
      <div className="flex items-center justify-between"><h3 className="font-semibold">Avisos de extracciones</h3>{sinLeer > 0 && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{sinLeer} sin leer</span>}</div>
      {(avisos.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay extracciones notificadas.</p>
      : <div className="space-y-2">{avisos.data?.map((a) => <article key={a.id} className="flex items-start gap-3 rounded-lg border p-3"><div className="mt-0.5 text-primary"><Droplets className="size-4" /></div><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{a.titulo}</p><p className="text-sm text-muted-foreground">{a.mensaje}</p><p className="mt-1 text-xs text-muted-foreground">{fecha(a.created_at)}</p></div>{!a.leido_en && <Button size="icon" variant="ghost" aria-label="Marcar aviso como leído" onClick={() => marcarLeido.mutate(a.id)}><Check className="size-4" /></Button>}</article>)}</div>}
    </div>
    <p className="flex items-start gap-2 text-xs text-muted-foreground"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />La cantidad total del producto también se actualiza al cargar o extraer litros. Los envases con contenido no se pueden eliminar.</p>
  </section>;
}
