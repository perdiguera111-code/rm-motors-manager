import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ArchiveRestore, RefreshCw, Search, ShieldCheck, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { miTallerQuery } from "@/lib/taller";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/panel/papelera")({
  head: () => ({ meta: [{ title: "Papelera · R&M Motors" }] }),
  component: PapeleraPage,
  errorComponent: ({ error, reset }) => (
    <div className="mx-auto max-w-xl space-y-3 rounded-xl border border-destructive/40 bg-card p-6">
      <h1 className="font-display text-xl font-bold">No se pudo cargar esta sección</h1>
      <p className="text-sm text-muted-foreground">{error instanceof Error ? error.message : String(error)}</p>
      <Button type="button" onClick={reset}>Reintentar</Button>
    </div>
  ),
});

type ElementoPapelera = {
  id: string;
  sucursal_id: string;
  sucursal_nombre: string;
  tabla: string;
  registro_id: string;
  datos_originales: Json;
  eliminado_por_nombre: string;
  eliminado_en: string;
};

const nombres: Record<string, string> = {
  clientes: "Cliente", vehiculos: "Vehículo", ordenes_trabajo: "Orden de trabajo",
  trabajos_orden: "Trabajo de orden", orden_items: "Ítem de orden",
  presupuestos: "Presupuesto", presupuesto_items: "Ítem de presupuesto",
  revisiones_mecanico: "Hoja de revisión", diagnosticos: "Diagnóstico",
  recordatorios: "Recordatorio", codigos_qr: "Código QR",
  certificados_garantia: "Certificado de garantía", evidencias_reparacion: "Evidencia",
  garantias_presets: "Plantilla de garantía", reclamos_garantia: "Reclamo de garantía",
  turnos: "Turno", historial_estados_orden: "Historial de orden",
  historial_estados_trabajo: "Historial de trabajo",
  historial_reclamos_garantia: "Historial de reclamo", stock_productos: "Producto de stock",
};

function campo(datos: Json, clave: string): string | null {
  if (!datos || typeof datos !== "object" || Array.isArray(datos)) return null;
  const valor = datos[clave];
  return typeof valor === "string" || typeof valor === "number" ? String(valor) : null;
}

function descripcion(item: ElementoPapelera): string {
  const datos = item.datos_originales;
  const nombre = campo(datos, "nombre") || campo(datos, "patente") ||
    campo(datos, "numero") || campo(datos, "titulo") || campo(datos, "descripcion");
  const detalle = [campo(datos, "marca"), campo(datos, "modelo")].filter(Boolean).join(" ");
  return [nombre || "Registro sin nombre", detalle].filter(Boolean).join(" · ");
}

function PapeleraPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const queryClient = useQueryClient();
  const [sucursal, setSucursal] = useState("todas");
  const [busqueda, setBusqueda] = useState("");
  const [restaurando, setRestaurando] = useState<string | null>(null);

  const papeleraQuery = useQuery({
    queryKey: ["papelera-registros", sucursal],
    queryFn: async () => {
      let consulta = supabase.from("papelera_registros").select("*").order("eliminado_en", { ascending: false }).limit(300);
      if (sucursal !== "todas") consulta = consulta.eq("sucursal_id", sucursal);
      const { data, error } = await consulta;
      if (error) throw error;
      return (data ?? []) as ElementoPapelera[];
    },
    enabled: taller?.rol === "dueno",
  });

  const sucursalesQuery = useQuery({
    queryKey: ["mis-sucursales"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("mis_sucursales");
      if (error) throw error;
      return data ?? [];
    },
    enabled: taller?.rol === "dueno",
  });

  const elementos = useMemo(() => (papeleraQuery.data ?? []).filter((item) => {
    const texto = [nombres[item.tabla] ?? item.tabla, descripcion(item), item.sucursal_nombre, item.eliminado_por_nombre]
      .join(" ").toLocaleLowerCase("es");
    return texto.includes(busqueda.trim().toLocaleLowerCase("es"));
  }), [papeleraQuery.data, busqueda]);

  async function restaurar(item: ElementoPapelera) {
    if (restaurando) return;
    setRestaurando(item.id);
    try {
      const { data, error } = await supabase.rpc("restaurar_papelera_registro", { _papelera_id: item.id });
      if (error) throw error;
      if (!data) throw new Error("El elemento ya no está en la papelera o no se pudo restaurar.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["papelera-registros"] }),
        queryClient.invalidateQueries(),
      ]);
      toast.success("Registro restaurado. Sus datos y relaciones originales se conservaron.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo restaurar el registro.");
    } finally {
      setRestaurando(null);
    }
  }

  if (taller?.rol !== "dueno") {
    return (
      <section className="rounded-xl border p-6 text-center">
        <ShieldCheck className="mx-auto size-9 text-muted-foreground" />
        <h1 className="mt-3 text-xl font-bold">Papelera de reciclaje</h1>
        <p className="mt-2 text-sm text-muted-foreground">La consulta y recuperación están reservadas a los dueños autorizados de la empresa.</p>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Trash2 className="size-4" /> Recuperación de información</p>
          <h1 className="font-display text-2xl font-bold">Papelera de reciclaje</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Los registros eliminados quedan ocultos, no destruidos. Al restaurarlos vuelven a aparecer con sus relaciones originales.</p>
        </div>
        <Button variant="outline" onClick={() => void papeleraQuery.refetch()} disabled={papeleraQuery.isFetching}>
          <RefreshCw className={papeleraQuery.isFetching ? "size-4 animate-spin" : "size-4"} /> Actualizar
        </Button>
      </div>

      <div className="rounded-xl border bg-muted/30 p-3 text-sm">
        <p className="font-semibold">Protección de datos</p>
        <p className="mt-1 text-muted-foreground">La auditoría, caja y movimientos financieros no se pueden enviar a esta papelera. No hay vaciado automático ni eliminación definitiva; los archivos adjuntos permanecen en su ubicación original.</p>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={busqueda} onChange={(event) => setBusqueda(event.target.value)} placeholder="Buscar por registro, sucursal o usuario…" className="pl-9" />
        </label>
        <select value={sucursal} onChange={(event) => setSucursal(event.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm">
          <option value="todas">Todas las sucursales</option>
          {(sucursalesQuery.data ?? []).map((s) => <option key={s.taller_id} value={s.taller_id}>{s.nombre}</option>)}
        </select>
      </div>

      {papeleraQuery.isPending ? (
        <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground">Cargando papelera…</div>
      ) : papeleraQuery.error ? (
        <div className="rounded-xl border border-destructive/30 p-5 text-sm text-destructive">No se pudo cargar la papelera: {papeleraQuery.error instanceof Error ? papeleraQuery.error.message : "Error desconocido"}</div>
      ) : elementos.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <Trash2 className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 font-semibold">La papelera está vacía</p>
          <p className="mt-1 text-sm text-muted-foreground">Los registros que se envíen a la papelera aparecerán acá.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {elementos.map((item) => (
            <article key={item.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">{nombres[item.tabla] ?? item.tabla}</span>
                  <span className="text-xs text-muted-foreground">{item.sucursal_nombre}</span>
                </div>
                <p className="mt-2 truncate font-semibold">{descripcion(item)}</p>
                <p className="mt-1 text-xs text-muted-foreground">Eliminó {item.eliminado_por_nombre} · {new Date(item.eliminado_en).toLocaleString("es-AR")}</p>
              </div>
              <Button onClick={() => void restaurar(item)} disabled={restaurando !== null} className="shrink-0">
                <ArchiveRestore className="size-4" /> {restaurando === item.id ? "Restaurando…" : "Restaurar"}
              </Button>
            </article>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">Se muestran hasta 300 elementos recientes. La recuperación queda registrada en la auditoría de la empresa.</p>
    </div>
  );
}
