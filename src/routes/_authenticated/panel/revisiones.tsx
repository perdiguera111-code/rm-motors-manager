import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ClipboardCopy, ClipboardList, FilePlus2, Link2, RefreshCw, ShieldCheck, Ban, Camera, FileText, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/panel/revisiones")({
  head: () => ({ meta: [{ title: "Hojas de revisión · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: RevisionesPage,
});

type Vehiculo = { id: string; patente: string; marca: string | null; modelo: string | null; anio: number | null };
type Orden = { id: string; numero: number; vehiculo_id: string | null };
type EmpleadoInterno = { id: string; nombre: string; apellido: string | null; especialidad: string | null; activo: boolean };
type Observacion = { sector: string; descripcion: string; estado: string };
type Foto = { nombre: string; path: string; tipo: string; url?: string };
type RevisionRow = { id: string; vehiculo_id: string | null; orden_id: string | null; estado: string; creada_en: string; vence_en: string | null; enviada_en: string | null; mecanico_nombre: string | null; empleado_taller_id: string | null; observaciones: Observacion[]; comentario_general: string | null; fotos: Foto[]; cliente_nombre: string | null; cliente_telefono: string | null; patente_ingresada: string | null; marca_ingresada: string | null; modelo_ingresado: string | null; anio_ingresado: number | null; km_ingreso: number | null };

const sectores: Record<string, string> = {
  motor: "Motor", transmision: "Transmisión", tren_delantero: "Tren delantero",
  frenos: "Frenos", electricidad: "Electricidad", refrigeracion: "Refrigeración",
  carroceria: "Carrocería", otros: "Otros",
};
const estados: Record<string, string> = {
  pendiente: "Pendiente", enviada: "Enviada", revocada: "Revocada", vencida: "Vencida",
};
const fecha = (v: string) => new Date(v).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });

function tokenSeguro() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function hashToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function RevisionesPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const qc = useQueryClient();
  // La tabla se incorpora mediante una migración nueva; los tipos generados se regeneran al validar el esquema local.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;
  const [vehiculoId, setVehiculoId] = useState("");
  const [ordenId, setOrdenId] = useState("");
  const [empleadoAsignadoId, setEmpleadoAsignadoId] = useState("");
  const [modoHojaBlanca, setModoHojaBlanca] = useState(false);
  const [clienteManual, setClienteManual] = useState("");
  const [telefonoManual, setTelefonoManual] = useState("");
  const [patenteManual, setPatenteManual] = useState("");
  const [marcaManual, setMarcaManual] = useState("");
  const [modeloManual, setModeloManual] = useState("");
  const [anioManual, setAnioManual] = useState("");
  const [kmManual, setKmManual] = useState("");
  const [numeroCedulaManual, setNumeroCedulaManual] = useState("");
  const [titularCedulaManual, setTitularCedulaManual] = useState("");
  const [duracion, setDuracion] = useState("48");
  const [enlaceCreado, setEnlaceCreado] = useState("");

  const vehiculos = useQuery({
    queryKey: ["revision-vehiculos", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Vehiculo[]> => {
      const { data, error } = await db.from("vehiculos").select("id,patente,marca,modelo,anio").eq("taller_id", taller!.id).order("patente");
      if (error) throw error;
      return data ?? [];
    },
  });
  const ordenes = useQuery({
    queryKey: ["revision-ordenes", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<Orden[]> => {
      const { data, error } = await db.from("ordenes_trabajo").select("id,numero,vehiculo_id").eq("taller_id", taller!.id).order("fecha_ingreso", { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
  const empleados = useQuery({
    queryKey: ["empleados-internos-revisiones", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async (): Promise<EmpleadoInterno[]> => {
      const { data, error } = await db.from("empleados_taller").select("id,nombre,apellido,especialidad,activo").eq("taller_id", taller!.id).eq("activo", true).order("nombre");
      if (error) throw error;
      return data ?? [];
    },
  });
  const revisiones = useQuery({
    queryKey: ["revisiones-mecanico", taller?.id],
    enabled: Boolean(taller?.id),
    queryFn: async () => {
      const { data, error } = await db.from("revisiones_mecanico").select("id,vehiculo_id,orden_id,estado,creada_en,vence_en,enviada_en,mecanico_nombre,empleado_taller_id,observaciones,comentario_general,fotos,cliente_nombre,cliente_telefono,patente_ingresada,marca_ingresada,modelo_ingresado,anio_ingresado,km_ingreso").eq("taller_id", taller!.id).order("creada_en", { ascending: false });
      if (error) throw error;
      const fotosFirmadas = await Promise.all((data ?? []).map(async (r: RevisionRow) => {
        const fotos = await Promise.all(((r.fotos ?? []) as Foto[]).map(async (foto) => {
          const { data: signed } = await db.storage.from("revisiones-mecanico").createSignedUrl(foto.path, 60 * 30);
          return { ...foto, url: signed?.signedUrl };
        }));
        return { ...r, fotos };
      }));
      return fotosFirmadas;
    },
  });

  const ordenesDelVehiculo = useMemo(() => ordenes.data?.filter((o) => o.vehiculo_id === vehiculoId) ?? [], [ordenes.data, vehiculoId]);
  const crear = useMutation({
    mutationFn: async () => {
      if (!modoHojaBlanca && !vehiculoId) throw new Error("Seleccioná un vehículo.");
      if (modoHojaBlanca && (clienteManual.trim().length < 2 || patenteManual.trim().length < 5 || marcaManual.trim().length < 2 || modeloManual.trim().length < 1)) {
        throw new Error("Completá cliente, patente, marca y modelo para la hoja en blanco.");
      }
      const user = await supabase.auth.getUser();
      if (!user.data.user) throw new Error("La sesión expiró. Volvé a ingresar.");
      const token = tokenSeguro();
      const token_hash = await hashToken(token);
      const vence_en = new Date(Date.now() + Number(duracion) * 60 * 60 * 1000).toISOString();
      const { error } = await db.from("revisiones_mecanico").insert({
        taller_id: taller!.id,
        vehiculo_id: modoHojaBlanca ? null : vehiculoId,
        orden_id: modoHojaBlanca ? null : ordenId || null,
        empleado_taller_id: empleadoAsignadoId || null,
        cliente_nombre: modoHojaBlanca ? clienteManual.trim() : null,
        cliente_telefono: modoHojaBlanca ? telefonoManual.trim() || null : null,
        patente_ingresada: modoHojaBlanca ? patenteManual.trim().toUpperCase() : null,
        marca_ingresada: modoHojaBlanca ? marcaManual.trim() : null,
        modelo_ingresado: modoHojaBlanca ? modeloManual.trim() : null,
        anio_ingresado: modoHojaBlanca && anioManual ? Number(anioManual) : null,
        km_ingreso: modoHojaBlanca && kmManual ? Number(kmManual) : null,
        datos_cedula: modoHojaBlanca ? { numero: numeroCedulaManual.trim() || null, titular: titularCedulaManual.trim() || null } : {},
        token_hash, vence_en, creada_por: user.data.user.id,
      });
      if (error) throw error;
      return `${window.location.origin}/revision/${token}`;
    },
    onSuccess: async (url) => {
      setEnlaceCreado(url);
      await qc.invalidateQueries({ queryKey: ["revisiones-mecanico", taller?.id] });
      toast.success("Enlace privado creado. Compartilo con el mecánico.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo crear el enlace."),
  });

  const revocar = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await db.rpc("revocar_revision_mecanico", { _revision_id: id });
      if (error) throw error;
      if (!data) throw new Error("La revisión ya fue enviada, venció o fue revocada.");
    },
    onSuccess: () => {
      toast.success("Enlace revocado.");
      qc.invalidateQueries({ queryKey: ["revisiones-mecanico", taller?.id] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo revocar el enlace."),
  });

  const eliminar = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await db.rpc("eliminar_revision_mecanico", { _revision_id: id });
      if (error) throw error;
      if (!data) throw new Error("La hoja ya no está disponible para eliminar.");
    },
    onSuccess: async () => {
      await Promise.all([qc.invalidateQueries({ queryKey: ["revisiones-mecanico", taller?.id] }), qc.invalidateQueries({ queryKey: ["papelera-registros"] })]);
      toast.success("Hoja enviada a la papelera.");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo eliminar la hoja."),
  });

  const vehiculoPorId = new Map((vehiculos.data ?? []).map((v) => [v.id, v]));
  if (taller?.rol !== "dueno") return <div className="rounded-xl border p-6 text-sm text-muted-foreground">Esta sección está disponible para el dueño del taller.</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><ClipboardList className="size-6" /></div>
        <div><h1 className="font-display text-2xl font-bold">Hojas de revisión del mecánico</h1><p className="mt-1 text-sm text-muted-foreground">Generá un enlace privado para que el mecánico revise un vehículo desde su celular, sin ingresar al sistema.</p></div>
      </div>

      <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex items-center gap-2 font-semibold"><FilePlus2 className="size-5 text-primary" /> Nueva hoja de revisión</div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={!modoHojaBlanca ? "default" : "outline"} onClick={() => { setModoHojaBlanca(false); setOrdenId(""); }}>Vehículo registrado</Button>
          <Button type="button" size="sm" variant={modoHojaBlanca ? "default" : "outline"} onClick={() => { setModoHojaBlanca(true); setVehiculoId(""); setOrdenId(""); }}>Hoja en blanco</Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {!modoHojaBlanca ? <>
            <div className="space-y-2">
              <Label htmlFor="revision-vehiculo">Vehículo</Label>
              <select id="revision-vehiculo" value={vehiculoId} onChange={(e) => { setVehiculoId(e.target.value); setOrdenId(""); }} className="h-11 w-full rounded-md border bg-background px-3 text-sm">
                <option value="">Seleccionar vehículo…</option>
                {(vehiculos.data ?? []).map((v) => <option key={v.id} value={v.id}>{v.patente} · {[v.marca,v.modelo,v.anio].filter(Boolean).join(" ")}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="revision-orden">Orden de trabajo (opcional)</Label>
              <select id="revision-orden" value={ordenId} onChange={(e) => setOrdenId(e.target.value)} disabled={!vehiculoId} className="h-11 w-full rounded-md border bg-background px-3 text-sm disabled:opacity-50">
                <option value="">Sin vincular a una orden</option>
                {ordenesDelVehiculo.map((o) => <option key={o.id} value={o.id}>Orden #{o.numero}</option>)}
              </select>
            </div>
          </> : <>
            <div className="space-y-2"><Label htmlFor="revision-cliente">Nombre del cliente *</Label><input id="revision-cliente" value={clienteManual} onChange={(e) => setClienteManual(e.target.value)} required className="h-11 w-full rounded-md border bg-background px-3 text-sm" placeholder="Nombre y apellido" /></div>
            <div className="space-y-2"><Label htmlFor="revision-telefono">Teléfono / WhatsApp</Label><input id="revision-telefono" value={telefonoManual} onChange={(e) => setTelefonoManual(e.target.value)} className="h-11 w-full rounded-md border bg-background px-3 text-sm" placeholder="Opcional" /></div>
            <div className="space-y-2"><Label htmlFor="revision-patente">Patente *</Label><input id="revision-patente" value={patenteManual} onChange={(e) => setPatenteManual(e.target.value.toUpperCase())} required maxLength={10} className="h-11 w-full rounded-md border bg-background px-3 text-sm uppercase" placeholder="AB123CD" /></div>
            <div className="space-y-2"><Label htmlFor="revision-marca">Marca *</Label><input id="revision-marca" value={marcaManual} onChange={(e) => setMarcaManual(e.target.value)} required className="h-11 w-full rounded-md border bg-background px-3 text-sm" placeholder="Marca" /></div>
            <div className="space-y-2"><Label htmlFor="revision-modelo">Modelo *</Label><input id="revision-modelo" value={modeloManual} onChange={(e) => setModeloManual(e.target.value)} required className="h-11 w-full rounded-md border bg-background px-3 text-sm" placeholder="Modelo" /></div>
            <div className="space-y-2"><Label htmlFor="revision-anio">Año</Label><input id="revision-anio" type="number" min="1900" max="2100" value={anioManual} onChange={(e) => setAnioManual(e.target.value)} className="h-11 w-full rounded-md border bg-background px-3 text-sm" /></div>
            <div className="space-y-2"><Label htmlFor="revision-km">Kilometraje</Label><input id="revision-km" type="number" min="0" value={kmManual} onChange={(e) => setKmManual(e.target.value)} className="h-11 w-full rounded-md border bg-background px-3 text-sm" /></div>
            <div className="space-y-2"><Label htmlFor="revision-cedula-numero">Número de cédula (opcional)</Label><input id="revision-cedula-numero" value={numeroCedulaManual} onChange={(e) => setNumeroCedulaManual(e.target.value)} className="h-11 w-full rounded-md border bg-background px-3 text-sm" /></div>
            <div className="space-y-2"><Label htmlFor="revision-cedula-titular">Titular de cédula (opcional)</Label><input id="revision-cedula-titular" value={titularCedulaManual} onChange={(e) => setTitularCedulaManual(e.target.value)} className="h-11 w-full rounded-md border bg-background px-3 text-sm" /></div>
          </>}
          <div className="space-y-2">
            <Label htmlFor="revision-empleado">Empleado responsable de la revisión</Label>
            <select id="revision-empleado" value={empleadoAsignadoId} onChange={(e) => setEmpleadoAsignadoId(e.target.value)} className="h-11 w-full rounded-md border bg-background px-3 text-sm">
              <option value="">Sin asignar (lo elige quien complete la hoja)</option>
              {(empleados.data ?? []).map((empleado) => <option key={empleado.id} value={empleado.id}>{[empleado.nombre, empleado.apellido].filter(Boolean).join(" ")}{empleado.especialidad ? " · " + empleado.especialidad : ""}</option>)}
            </select>
            <p className="text-xs text-muted-foreground">El mecánico recibirá el enlace con este responsable preseleccionado y podrá confirmarlo o cambiarlo.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="revision-duracion">El enlace vence después de</Label>
            <select id="revision-duracion" value={duracion} onChange={(e) => setDuracion(e.target.value)} className="h-11 w-full rounded-md border bg-background px-3 text-sm">
              <option value="24">24 horas</option><option value="48">48 horas</option><option value="72">3 días</option><option value="168">7 días</option>
            </select>
          </div>
        </div>
        <Button onClick={() => crear.mutate()} disabled={crear.isPending || (!modoHojaBlanca && !vehiculoId) || (modoHojaBlanca && (clienteManual.trim().length < 2 || patenteManual.trim().length < 5 || marcaManual.trim().length < 2 || modeloManual.trim().length < 1))} className="w-full sm:w-auto">
          <Link2 className="mr-2 size-4" />{crear.isPending ? "Generando enlace…" : "Generar enlace privado"}
        </Button>
        {enlaceCreado && <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p className="text-sm font-semibold text-primary">Enlace creado. Copialo ahora y envialo al mecánico.</p>
          <div className="break-all rounded bg-background p-2 text-xs">{enlaceCreado}</div>
          <Button variant="outline" onClick={() => { void navigator.clipboard.writeText(enlaceCreado).then(() => toast.success("Enlace copiado."), () => toast.error("No se pudo copiar el enlace.")); }}><ClipboardCopy className="mr-2 size-4" />Copiar enlace</Button>
          <p className="text-xs text-muted-foreground">Por seguridad, el enlace completo se muestra sólo al crearlo. Si lo perdés, revocá esta hoja y generá otra.</p>
        </div>}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3"><h2 className="font-display text-lg font-bold">Historial de revisiones</h2><Button variant="ghost" size="sm" onClick={() => void revisiones.refetch()}><RefreshCw className="mr-2 size-4" />Actualizar</Button></div>
        {revisiones.isLoading ? <p className="text-sm text-muted-foreground">Cargando revisiones…</p> : revisiones.data?.length ? revisiones.data.map((r: RevisionRow) => {
          const v = r.vehiculo_id ? vehiculoPorId.get(r.vehiculo_id) : undefined;
          const patenteRevision = v?.patente ?? r.patente_ingresada ?? "Vehículo";
          const descripcionVehiculo = [v?.marca ?? r.marca_ingresada, v?.modelo ?? r.modelo_ingresado, v?.anio ?? r.anio_ingresado].filter(Boolean).join(" ");
          const obs = (r.observaciones ?? []) as Observacion[];
          return <article key={r.id} className="space-y-3 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="font-semibold">{patenteRevision} · {descripcionVehiculo}</p>{r.cliente_nombre && <p className="text-xs text-muted-foreground">Cliente: {r.cliente_nombre}{r.cliente_telefono ? " · " + r.cliente_telefono : ""}</p>}<p className="text-xs text-muted-foreground">Creada: {fecha(r.creada_en)}{r.enviada_en ? ` · Enviada: ${fecha(r.enviada_en)}` : ""}{r.mecanico_nombre ? ` · Mecánico: ${r.mecanico_nombre}` : r.empleado_taller_id ? ` · Responsable asignado: ${(empleados.data ?? []).find((e) => e.id === r.empleado_taller_id)?.nombre ?? "Empleado del taller"}` : ""}</p></div>
              <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">{estados[r.estado] ?? r.estado}</span>
            </div>
            {r.estado === "pendiente" && <p className="text-xs text-muted-foreground">Enlace vence: {r.vence_en ? fecha(r.vence_en) : "Sin vencimiento"}</p>}
            {obs.map((o,i) => <div key={i} className="rounded-lg bg-muted/50 p-3"><p className="text-xs font-semibold uppercase text-muted-foreground">{sectores[o.sector] ?? o.sector} · {o.estado === "requiere_reparacion" ? "Requiere reparación" : o.estado === "recomendacion" ? "Recomendación" : "Informativo"}</p><p className="mt-1 whitespace-pre-wrap text-sm">{o.descripcion}</p></div>)}
            {r.comentario_general && <p className="whitespace-pre-wrap text-sm">{r.comentario_general}</p>}
            {r.fotos?.length > 0 && <div className="flex flex-wrap gap-2">{r.fotos.map((f: Foto,i: number) => f.url ? <a key={i} href={f.url} target="_blank" rel="noreferrer"><img src={f.url} alt={f.nombre} className="size-20 rounded-lg object-cover" /></a> : <span key={i} className="text-xs text-muted-foreground"><Camera className="inline size-4" /> {f.nombre}</span>)}</div>}
            {r.estado === "pendiente" && <Button variant="outline" size="sm" onClick={() => revocar.mutate(r.id)} disabled={revocar.isPending}><Ban className="mr-2 size-4" />Revocar enlace</Button>}{r.estado === "enviada" && <Button size="sm" onClick={() => { window.location.href = `/panel/presupuestos?revision=${encodeURIComponent(r.id)}`; }}><FileText className="mr-2 size-4" />Preparar presupuesto</Button>}{(r.estado === "revocada" || r.estado === "vencida") && <Button size="sm" variant="ghost" disabled={eliminar.isPending} onClick={() => { if (window.confirm("¿Seguro que deseas eliminar esta hoja de revisión? Se enviará a la papelera y podrás recuperarla.")) eliminar.mutate(r.id); }}><Trash2 className="mr-2 size-4 text-destructive"/>Eliminar enlace</Button>}
          </article>;
        }) : <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground"><ShieldCheck className="mx-auto mb-2 size-8 opacity-50" />Todavía no generaste hojas de revisión.</div>}
      </section>
    </div>
  );
}
