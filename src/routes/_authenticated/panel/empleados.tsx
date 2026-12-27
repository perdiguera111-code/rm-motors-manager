import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { LoaderCircle, RefreshCw, ShieldCheck, ShieldAlert, Trash2, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/panel/empleados")({
  head: () => ({ meta: [{ title: "Empleados y permisos · R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: EmpleadosPage,
});

type Sucursal = { id: string; nombre: string };
type AccesoSucursal = { taller_id: string; nombre: string; puede_administrar: boolean };
type Integrante = {
  user_id: string;
  email: string;
  nombre: string;
  rol: "propietario" | "encargado" | "empleado";
  acceso_completo: boolean;
  sucursales: AccesoSucursal[];
  creado_en: string | null;
  invitacion_pendiente?: boolean;
};
type EquipoData = { members: Integrante[]; sucursales: Sucursal[]; puede_crear_propietarios: boolean };
type EmpleadoInterno = { id: string; nombre: string; apellido: string | null; especialidad: string | null; activo: boolean; creado_en: string; sueldo_mensual: number | null; frecuencia_pago: "mensual" | "quincenal" | "semanal" | "diario"; fecha_ingreso: string | null };

async function ejecutarAccion(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("gestion-empleados", { body });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}

function EmpleadosPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const qc = useQueryClient();
  // Personal interno del taller: no necesita correo ni cuenta de acceso.
  // El esquema de esta tabla se mantiene separado de las cuentas de plataforma.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;
  const [empleadoNombre, setEmpleadoNombre] = useState("");
  const [empleadoApellido, setEmpleadoApellido] = useState("");
  const [empleadoEspecialidad, setEmpleadoEspecialidad] = useState("");
  const [empleadoSueldo, setEmpleadoSueldo] = useState("");
  const [empleadoFrecuencia, setEmpleadoFrecuencia] = useState<"mensual" | "quincenal" | "semanal" | "diario">("mensual");
  const [empleadoFechaIngreso, setEmpleadoFechaIngreso] = useState("");
  const [empleadoEditando, setEmpleadoEditando] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [nombre, setNombre] = useState("");
  const [rol, setRol] = useState<"empleado" | "propietario">("empleado");
  const [accesoCompleto, setAccesoCompleto] = useState(false);
  const [sucursalesSeleccionadas, setSucursalesSeleccionadas] = useState<string[]>([]);
  const [usuarioActual, setUsuarioActual] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [sucursalesEdicion, setSucursalesEdicion] = useState<string[]>([]);
  const [accesoEdicion, setAccesoEdicion] = useState(false);
  const [rolEdicion, setRolEdicion] = useState<"propietario" | "empleado">("empleado");

  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setUsuarioActual(data.user?.id ?? null)); }, []);

  const equipo = useQuery({
    queryKey: ["gestion-empleados", taller?.id],
    enabled: Boolean(taller?.id) && taller?.rol === "dueno",
    queryFn: async () => (await ejecutarAccion({ action: "listar" })) as EquipoData,
  });

  const sucursales = useMemo(() => equipo.data?.sucursales ?? [], [equipo.data?.sucursales]);
  const sueldoMensualIngresado = Number(empleadoSueldo.replace(",", "."));
  const pagoCalculado = Number.isFinite(sueldoMensualIngresado) && sueldoMensualIngresado > 0
    ? sueldoMensualIngresado / (empleadoFrecuencia === "quincenal" ? 2 : empleadoFrecuencia === "semanal" ? 4 : empleadoFrecuencia === "diario" ? 21 : 1)
    : null;
  const personalInterno = useQuery({
    queryKey: ["empleados-internos", taller?.id],
    enabled: Boolean(taller?.id) && taller?.rol === "dueno",
    queryFn: async (): Promise<EmpleadoInterno[]> => {
      const { data, error } = await db.from("empleados_taller")
        .select("id,nombre,apellido,especialidad,activo,creado_en,sueldo_mensual,frecuencia_pago,fecha_ingreso")
        .eq("taller_id", taller!.id).order("nombre");
      if (error) throw error;
      return (data ?? []) as EmpleadoInterno[];
    },
  });
  const guardarEmpleadoInterno = useMutation({
    mutationFn: async () => {
      const nombre = empleadoNombre.trim();
      const apellido = empleadoApellido.trim();
      if (nombre.length < 2) throw new Error("Ingresá el nombre del empleado.");
      const sueldo = empleadoSueldo.trim() ? Number(empleadoSueldo.replace(",", ".")) : null;
      if (sueldo !== null && (!Number.isFinite(sueldo) || sueldo <= 0)) throw new Error("El sueldo mensual debe ser mayor a cero.");
      const datos = {
        nombre, apellido: apellido || null, especialidad: empleadoEspecialidad.trim() || null,
        sueldo_mensual: sueldo, frecuencia_pago: empleadoFrecuencia,
        fecha_ingreso: empleadoFechaIngreso || null,
      };
      if (empleadoEditando) {
        const { error } = await db.from("empleados_taller").update(datos)
          .eq("id", empleadoEditando).eq("taller_id", taller!.id);
        if (error) throw error;
      } else {
        const { error } = await db.from("empleados_taller").insert({ ...datos, taller_id: taller!.id, activo: true });
        if (error) throw error;
      }
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["empleados-internos", taller?.id] });
      toast.success(empleadoEditando ? "Empleado interno actualizado." : "Empleado interno agregado sin crear una cuenta.");
      setEmpleadoNombre(""); setEmpleadoApellido(""); setEmpleadoEspecialidad(""); setEmpleadoSueldo(""); setEmpleadoFrecuencia("mensual"); setEmpleadoFechaIngreso(""); setEmpleadoEditando(null);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo guardar el empleado interno."),
  });
  const cambiarEstadoEmpleadoInterno = useMutation({
    mutationFn: async ({ id, activo }: { id: string; activo: boolean }) => {
      const { error } = await db.from("empleados_taller").update({ activo })
        .eq("id", id).eq("taller_id", taller!.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["empleados-internos", taller?.id] });
      toast.success("Estado del empleado actualizado.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo actualizar el empleado."),
  });
  useEffect(() => {
    if (sucursales.length && sucursalesSeleccionadas.length === 0) {
      setSucursalesSeleccionadas(sucursales.map((sucursal) => sucursal.id));
    }
  }, [sucursales, sucursalesSeleccionadas.length]);

  const invitar = useMutation({
    mutationFn: async () => {
      const branchIds = rol === "propietario" ? sucursales.map((sucursal) => sucursal.id) : sucursalesSeleccionadas;
      if (rol !== "propietario" && branchIds.length === 0) throw new Error("Seleccioná al menos una sucursal.");
      return ejecutarAccion({
        action: "invitar",
        email,
        nombre,
        rol,
        acceso_completo: rol === "propietario" || accesoCompleto,
        sucursales: branchIds,
      });
    },
    onSuccess: async (data: { message?: string }) => {
      toast.success(data?.message ?? "Integrante agregado.");
      setEmail("");
      setNombre("");
      setRol("empleado");
      setAccesoCompleto(false);
      setSucursalesSeleccionadas(sucursales.map((sucursal) => sucursal.id));
      await qc.invalidateQueries({ queryKey: ["gestion-empleados", taller?.id] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo agregar el integrante."),
  });

  const cambiarAcceso = useMutation({
    mutationFn: async (integrante: Integrante) => {
      const branchIds = integrante.sucursales.map((sucursal) => sucursal.taller_id);
      return ejecutarAccion({
        action: "actualizar",
        user_id: integrante.user_id,
        acceso_completo: !integrante.acceso_completo,
        sucursales: branchIds,
      });
    },
    onSuccess: async (data: { message?: string }) => {
      toast.success(data?.message ?? "Permisos actualizados.");
      await qc.invalidateQueries({ queryKey: ["gestion-empleados", taller?.id] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudieron actualizar los permisos."),
  });

  const guardarEdicion = useMutation({
    mutationFn: async (integrante: Integrante) => ejecutarAccion({
      action: "actualizar",
      user_id: integrante.user_id,
      acceso_completo: rolEdicion === "propietario" || accesoEdicion,
      rol: rolEdicion,
      sucursales: rolEdicion === "propietario" ? sucursales.map((sucursal) => sucursal.id) : sucursalesEdicion,
    }),
    onSuccess: async (data: { message?: string }) => {
      toast.success(data?.message ?? "Integrante actualizado.");
      setEditando(null);
      await qc.invalidateQueries({ queryKey: ["gestion-empleados", taller?.id] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo editar el integrante."),
  });

  const reenviarAcceso = useMutation({
    mutationFn: async (integrante: Integrante) => ejecutarAccion({ action: "reenviar_acceso", user_id: integrante.user_id }),
    onSuccess: (data: { message?: string }) => toast.success(data?.message ?? "Correo de acceso enviado."),
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo enviar el correo de acceso."),
  });

  const quitar = useMutation({
    mutationFn: async (integrante: Integrante) => ejecutarAccion({ action: "quitar", user_id: integrante.user_id }),
    onSuccess: async (data: { message?: string }) => {
      toast.success(data?.message ?? "Acceso revocado.");
      await qc.invalidateQueries({ queryKey: ["gestion-empleados", taller?.id] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo revocar el acceso."),
  });

  if (taller?.rol !== "dueno") {
    return <div className="rounded-xl border bg-card p-6"><ShieldAlert className="mb-3 size-8 text-destructive" /><h1 className="font-semibold">Acceso restringido</h1><p className="mt-1 text-sm text-muted-foreground">Sólo las cuentas con acceso completo pueden administrar integrantes del taller.</p></div>;
  }

  function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    invitar.mutate();
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Users className="size-4" /> Equipo del taller</p>
          <h1 className="font-display text-2xl font-bold">Empleados y permisos</h1>
          <p className="text-sm text-muted-foreground">Invitá empleados u otros propietarios y definí qué nivel de acceso tendrán en cada sucursal.</p>
        </div>
        <Button variant="outline" onClick={() => void equipo.refetch()} disabled={equipo.isFetching}><RefreshCw className={equipo.isFetching ? "size-4 animate-spin" : "size-4"} /> Actualizar</Button>
      </header>

      <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
        <div><h2 className="flex items-center gap-2 font-semibold"><UserPlus className="size-5" /> Agregar integrante</h2><p className="mt-1 text-sm text-muted-foreground">Si el correo ya tiene una cuenta, se vincula. Si todavía no tiene cuenta, recibirá una invitación por correo.</p></div>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={enviar}>
          <div className="space-y-2"><Label htmlFor="empleado-nombre">Nombre y apellido</Label><Input id="empleado-nombre" value={nombre} onChange={(event) => setNombre(event.target.value)} placeholder="Nombre del integrante" required minLength={2} maxLength={100} /></div>
          <div className="space-y-2"><Label htmlFor="empleado-email">Correo electrónico</Label><Input id="empleado-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="persona@correo.com" required /></div>
          <div className="space-y-2"><Label htmlFor="empleado-rol">Tipo de acceso</Label><select id="empleado-rol" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={rol} onChange={(event) => { const next = event.target.value as "empleado" | "propietario"; setRol(next); if (next === "propietario") { setAccesoCompleto(true); setSucursalesSeleccionadas(sucursales.map((sucursal) => sucursal.id)); } else setAccesoCompleto(false); }}><option value="empleado">Empleado</option>{equipo.data?.puede_crear_propietarios && <option value="propietario">Otro propietario</option>}</select></div>
          <div className="space-y-2">
            <Label>Nivel de permisos</Label>
            <label className="flex min-h-10 items-center gap-2 rounded-md border px-3 text-sm">
              <input type="checkbox" checked={rol === "propietario" || accesoCompleto} disabled={rol === "propietario"} onChange={(event) => setAccesoCompleto(event.target.checked)} />
              <span><b>Acceso completo</b><span className="block text-xs text-muted-foreground">Administración del taller y sus sucursales.</span></span>
            </label>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Sucursales habilitadas</Label>
            {equipo.isLoading ? <p className="text-sm text-muted-foreground">Cargando sucursales…</p> : sucursales.length === 0 ? <p className="text-sm text-muted-foreground">No hay sucursales disponibles.</p> : (
              <div className="grid gap-2 sm:grid-cols-2">
                {sucursales.map((sucursal) => (
                  <label key={sucursal.id} className="flex items-center gap-2 rounded-md border p-3 text-sm">
                    <input
                      type="checkbox"
                      checked={rol === "propietario" || sucursalesSeleccionadas.includes(sucursal.id)}
                      disabled={rol === "propietario"}
                      onChange={(event) => setSucursalesSeleccionadas((current) => event.target.checked ? [...current, sucursal.id] : current.filter((id) => id !== sucursal.id))}
                    />
                    {sucursal.nombre}
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-2">
            <p className="text-xs text-muted-foreground">Acceso limitado: operación diaria. Acceso completo: caja, stock, configuración y administración.</p>
            <Button type="submit" disabled={invitar.isPending || equipo.isLoading || sucursales.length === 0}>
              {invitar.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
              {rol === "propietario" ? "Invitar propietario" : "Agregar empleado"}
            </Button>
          </div>
        </form>
      </section>

      <section className="space-y-4 rounded-xl border bg-card p-4">
        <div>
          <h2 className="font-semibold">Personal interno del taller</h2>
          <p className="text-sm text-muted-foreground">Registrá a todo el personal, incluido el dueño del taller, sin pedir correo, contraseña ni cuenta de R&M Motors. Estos nombres se usan en órdenes, revisiones, despachos de fluidos y liquidación de sueldos.</p>
        </div>
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(event) => { event.preventDefault(); guardarEmpleadoInterno.mutate(); }}>
          <label className="space-y-1 text-sm">Nombre *<Input value={empleadoNombre} onChange={(event) => setEmpleadoNombre(event.target.value)} placeholder="Nombre" required /></label>
          <label className="space-y-1 text-sm">Apellido<Input value={empleadoApellido} onChange={(event) => setEmpleadoApellido(event.target.value)} placeholder="Apellido" /></label>
          <label className="space-y-1 text-sm">Especialidad / función<Input value={empleadoEspecialidad} onChange={(event) => setEmpleadoEspecialidad(event.target.value)} placeholder="Mecánico, electricista…" /></label>
          <label className="space-y-1 text-sm">Sueldo mensual de referencia (ARS)<Input type="number" min="0" step="0.01" value={empleadoSueldo} onChange={(event) => setEmpleadoSueldo(event.target.value)} placeholder="Ej. 1600000" /></label>
          <label className="space-y-1 text-sm">Forma de pago<select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={empleadoFrecuencia} onChange={(event) => setEmpleadoFrecuencia(event.target.value as typeof empleadoFrecuencia)}><option value="mensual">Mensual · 1 sueldo</option><option value="quincenal">Quincenal · sueldo ÷ 2</option><option value="semanal">Semanal · sueldo ÷ 4</option><option value="diario">Por día · sueldo ÷ 21</option></select>{pagoCalculado != null && <span className="block text-xs text-muted-foreground">Pago calculado: {pagoCalculado.toLocaleString("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:2})}</span>}</label>
          <label className="space-y-1 text-sm">Fecha de ingreso<Input type="date" value={empleadoFechaIngreso} onChange={(event) => setEmpleadoFechaIngreso(event.target.value)} /><span className="block text-xs text-muted-foreground">Se usa para prorratear el aguinaldo. Si la dejás vacía, se considera el semestre completo.</span></label>
          <div className="flex items-end gap-2">
            <Button type="submit" disabled={guardarEmpleadoInterno.isPending || taller?.rol !== "dueno"}>{guardarEmpleadoInterno.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <UserPlus className="size-4" />}{empleadoEditando ? "Guardar cambios" : "Agregar empleado"}</Button>
            {empleadoEditando && <Button type="button" variant="outline" onClick={() => { setEmpleadoEditando(null); setEmpleadoNombre(""); setEmpleadoApellido(""); setEmpleadoEspecialidad(""); setEmpleadoSueldo(""); setEmpleadoFrecuencia("mensual"); setEmpleadoFechaIngreso(""); }}>Cancelar</Button>}
          </div>
        </form>
        {personalInterno.isLoading ? <div className="flex justify-center p-5"><LoaderCircle className="size-5 animate-spin" /></div>
        : personalInterno.error ? <p className="text-sm text-destructive">No se pudo cargar el personal interno: {personalInterno.error instanceof Error ? personalInterno.error.message : JSON.stringify(personalInterno.error)}</p>
        : (personalInterno.data ?? []).length === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Todavía no hay empleados internos registrados.</p>
        : <div className="grid gap-2 sm:grid-cols-2">{personalInterno.data?.map((empleado) => <article key={empleado.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
          <div><p className="font-medium">{[empleado.nombre, empleado.apellido].filter(Boolean).join(" ")}</p><p className="text-xs text-muted-foreground">{empleado.especialidad || "Sin especialidad asignada"}</p>{empleado.sueldo_mensual != null && <p className="mt-1 text-sm font-medium tabular-nums">Sueldo: {Number(empleado.sueldo_mensual).toLocaleString("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:0})} · {empleado.frecuencia_pago === "quincenal" ? "Quincenal" : empleado.frecuencia_pago === "semanal" ? "Semanal" : empleado.frecuencia_pago === "diario" ? "Por día" : "Mensual"} ({(Number(empleado.sueldo_mensual) / (empleado.frecuencia_pago === "quincenal" ? 2 : empleado.frecuencia_pago === "semanal" ? 4 : empleado.frecuencia_pago === "diario" ? 21 : 1)).toLocaleString("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:0})} por pago)</p>}<span className={empleado.activo ? "mt-1 inline-flex rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-700" : "mt-1 inline-flex rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"}>{empleado.activo ? "Activo" : "Inactivo"}</span></div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => { setEmpleadoEditando(empleado.id); setEmpleadoNombre(empleado.nombre); setEmpleadoApellido(empleado.apellido ?? ""); setEmpleadoEspecialidad(empleado.especialidad ?? ""); setEmpleadoSueldo(empleado.sueldo_mensual == null ? "" : String(empleado.sueldo_mensual)); setEmpleadoFrecuencia(empleado.frecuencia_pago ?? "mensual"); setEmpleadoFechaIngreso(empleado.fecha_ingreso ?? ""); }}>Editar</Button>
            <Button type="button" size="sm" variant={empleado.activo ? "ghost" : "outline"} disabled={cambiarEstadoEmpleadoInterno.isPending} onClick={() => cambiarEstadoEmpleadoInterno.mutate({ id: empleado.id, activo: !empleado.activo })}>{empleado.activo ? "Desactivar" : "Reactivar"}</Button>
          </div>
        </article>)}</div>}
      </section>

      <section className="space-y-3">
        <div><h2 className="font-semibold">Cuentas con acceso a la plataforma</h2><p className="text-xs text-muted-foreground">Los permisos se aplican por sucursal y se verifican también en la base de datos.</p></div>
        {equipo.isLoading ? <div className="flex justify-center rounded-xl border bg-card p-8"><LoaderCircle className="size-5 animate-spin" /></div> : equipo.error ? <div className="rounded-xl border border-destructive/40 bg-card p-4 text-sm text-destructive">{equipo.error instanceof Error ? equipo.error.message : "No se pudo cargar el equipo."}</div> : (equipo.data?.members ?? []).length === 0 ? <div className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">Todavía no hay integrantes agregados.</div> : (
          <div className="space-y-3">
            {(equipo.data?.members ?? []).map((integrante) => (
              <article key={integrante.user_id} className="space-y-3 rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h3 className="font-semibold">{integrante.nombre || integrante.email}</h3><p className="text-sm text-muted-foreground">{integrante.email}</p>{integrante.invitacion_pendiente && <span className="mt-1 inline-flex rounded-full bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">Invitación pendiente · debe aceptar y crear su contraseña</span>}</div>
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">{integrante.rol === "propietario" ? "Propietario" : integrante.rol === "encargado" ? "Encargado" : "Empleado"}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs">{integrante.acceso_completo ? <ShieldCheck className="size-3" /> : <ShieldAlert className="size-3" />}{integrante.acceso_completo ? "Acceso completo" : "Acceso limitado"}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">{integrante.sucursales.map((sucursal) => <span key={sucursal.taller_id} className="rounded-md border px-2 py-1 text-xs">{sucursal.nombre} · {sucursal.puede_administrar ? "Completo" : "Limitado"}</span>)}</div>
                {(integrante.user_id !== usuarioActual && (integrante.rol !== "propietario" || equipo.data?.puede_crear_propietarios)) && (
                  <div className="flex flex-wrap gap-2 border-t pt-3">
                    <Button size="sm" variant="outline" onClick={() => { setEditando(integrante.user_id); setSucursalesEdicion(integrante.sucursales.map((x) => x.taller_id)); setAccesoEdicion(integrante.acceso_completo); setRolEdicion(integrante.rol === "propietario" ? "propietario" : "empleado"); }}>Editar invitación / accesos</Button><Button size="sm" variant="outline" disabled={reenviarAcceso.isPending} onClick={() => { if (window.confirm("¿Enviar a " + integrante.email + " un enlace seguro para crear o restablecer su contraseña?")) reenviarAcceso.mutate(integrante); }}>Enviar acceso por correo</Button>
                    {integrante.rol !== "propietario" && <Button size="sm" variant="outline" disabled={cambiarAcceso.isPending} onClick={() => cambiarAcceso.mutate(integrante)}>{integrante.acceso_completo ? "Cambiar a acceso limitado" : "Dar acceso completo"}</Button>}
                    <Button size="sm" variant="destructive" disabled={quitar.isPending} onClick={() => { if (window.confirm("¿Revocar el acceso de " + integrante.email + "? La cuenta de usuario se conservará.")) quitar.mutate(integrante); }}><Trash2 className="size-4" /> {integrante.rol === "propietario" ? "Quitar propietario" : integrante.invitacion_pendiente ? "Cancelar invitación" : "Revocar acceso"}</Button>
                  </div>
                )}
                {editando === integrante.user_id && integrante.user_id !== usuarioActual && <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
                  <p className="text-sm font-semibold">Editar invitación, rol y permisos</p>
                  {equipo.data?.puede_crear_propietarios && <div className="space-y-1"><Label>Rol del integrante</Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={rolEdicion} onChange={(event) => setRolEdicion(event.target.value as "propietario" | "empleado")}><option value="empleado">Empleado</option><option value="propietario">Propietario</option></select></div>}
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rolEdicion === "propietario" || accesoEdicion} disabled={rolEdicion === "propietario"} onChange={(event) => setAccesoEdicion(event.target.checked)} /> Acceso completo de administración</label>
                  {rolEdicion !== "propietario" && <div className="grid gap-2 sm:grid-cols-2">{sucursales.map((sucursal) => <label key={sucursal.id} className="flex items-center gap-2 rounded-md border bg-card p-2 text-sm"><input type="checkbox" checked={sucursalesEdicion.includes(sucursal.id)} onChange={(event) => setSucursalesEdicion((current) => event.target.checked ? [...current, sucursal.id] : current.filter((id) => id !== sucursal.id))} />{sucursal.nombre}</label>)}</div>}
                  <div className="flex gap-2"><Button size="sm" disabled={guardarEdicion.isPending || (rolEdicion !== "propietario" && sucursalesEdicion.length === 0)} onClick={() => guardarEdicion.mutate(integrante)}>Guardar cambios</Button><Button size="sm" variant="outline" onClick={() => setEditando(null)}>Cancelar</Button></div>
                </div>}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}