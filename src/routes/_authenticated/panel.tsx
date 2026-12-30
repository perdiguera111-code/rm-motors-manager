import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { LogOut, Menu, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Wrench, Phone, MapPin, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { SECCIONES, SECCIONES_SOLO_DUENO } from "@/lib/secciones";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { GuiaInicial } from "@/components/GuiaInicial";
import { BuscadorGlobal } from "@/components/BuscadorGlobal";
import { AsistenteCampanita } from "@/components/AsistenteResumen";
import { usePreferencias } from "@/components/PreferenciasProvider";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/panel")({
  head: () => ({ meta: [{ title: "Panel · R&M Motors" }] }),
  beforeLoad: async ({ context }) => {
    const taller = await context.queryClient.ensureQueryData(miTallerQuery);
    if (!taller) throw redirect({ to: "/configurar" });
  },
  component: PanelLayout,
});

function Logo({ url, nombre, className }: { url: string | null; nombre: string; className?: string }) {
  return url ? (
    <img src={url} alt={`Logo de ${nombre}`} className={cn("rounded-lg object-cover", className)} />
  ) : (
    <div className={cn("grid place-items-center rounded-lg bg-primary font-display font-bold text-primary-foreground", className)}>
      {nombre.slice(0, 1).toUpperCase()}
    </div>
  );
}

function PanelLayout() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const { traducir } = usePreferencias();
  const [colapsado, setColapsado] = useState(false);
  const [masAbierto, setMasAbierto] = useState(false);
  const [sucursales, setSucursales] = useState<Array<{ taller_id: string; nombre: string; direccion: string | null; telefono: string | null; rol: string; es_activa: boolean }>>([]);
  const [cambiandoSucursal, setCambiandoSucursal] = useState(false);
  const [esSuperAdministrador, setEsSuperAdministrador] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const tallerId = taller?.id;
  useEffect(() => {
    let vigente = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (vigente) setEsSuperAdministrador(data.user?.app_metadata?.["platform_admin"] === true);
    });
    return () => { vigente = false; };
  }, []);
  useEffect(() => {
    if (!tallerId) return;
    let vigente = true;
    void supabase.rpc("mis_sucursales").then(({ data, error }) => {
      if (!vigente) return;
      if (error) {
        toast.error("No se pudieron cargar las sucursales.");
        return;
      }
      setSucursales(data ?? []);
    });
    return () => { vigente = false; };
  }, [tallerId]);

  if (!taller) return null;
  const seccionesVisibles = SECCIONES.filter((s) => taller.rol === "dueno" || !SECCIONES_SOLO_DUENO.has(s.to));

  async function cambiarSucursal(tallerId: string) {
    if (!taller || !tallerId || tallerId === taller.id || cambiandoSucursal) return;
    setCambiandoSucursal(true);
    try {
      const { error } = await supabase.rpc("seleccionar_sucursal", { _taller_id: tallerId });
      if (error) throw error;
      await qc.cancelQueries();
      qc.clear();
      await qc.ensureQueryData(miTallerQuery);
      toast.success("Sucursal cambiada correctamente. Actualizando el panel…");
      // Reinicia también los datos locales de la sección actual, no sólo la ficha del taller.
      window.location.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cambiar de sucursal.");
    } finally {
      setCambiandoSucursal(false);
    }
  }

  async function salir() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const linkCls = "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";

  return (
    <div className="panel-shell min-h-screen bg-background md:flex">
      {/* Menú lateral (computadora) */}
      <aside className={cn("sticky top-0 hidden h-screen shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-all md:flex", colapsado ? "w-[72px]" : "w-64")}>
        <div className="flex h-16 items-center gap-2 px-4 font-display text-lg font-bold text-sidebar-foreground">
          <Wrench className="size-5 shrink-0 text-sidebar-primary" />
          {!colapsado && <span className="truncate">R&M Motors</span>}
        </div>
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {seccionesVisibles.map((s) => (
            <Link key={s.to} to={s.to} activeOptions={{ exact: true }} title={s.label}
              className={cn(linkCls, "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground")}
              activeProps={{ className: "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary hover:text-sidebar-primary-foreground" }}>
              <s.icon className="size-5 shrink-0" />
              {!colapsado && <span className="truncate">{traducir(s.label)}</span>}
            </Link>
          ))}
          {esSuperAdministrador && <Link to="/plataforma" title="Superadministrador" className={cn(linkCls, "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground")} activeProps={{ className: "bg-sidebar-primary text-sidebar-primary-foreground" }}><ShieldCheck className="size-5 shrink-0" />{!colapsado && <span className="truncate">Superadministrador</span>}</Link>}
        </nav>
        <div className="space-y-1 border-t border-sidebar-border p-3">
          <button onClick={() => setColapsado((v) => !v)} className={cn(linkCls, "w-full")} aria-label={colapsado ? "Expandir menú" : "Colapsar menú"}>
            {colapsado ? <PanelLeftOpen className="size-5 shrink-0" /> : <PanelLeftClose className="size-5 shrink-0" />}
            {!colapsado && "Colapsar"}
          </button>
          <button onClick={salir} className={cn(linkCls, "w-full")} title="Cerrar sesión">
            <LogOut className="size-5 shrink-0" />
            {!colapsado && "Cerrar sesión"}
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1 pb-20 md:pb-0">
        {/* Encabezado con datos del taller */}
        <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-lg font-bold text-primary-foreground">R</div>
              <div className="min-w-0">
                <p className="truncate font-display font-bold leading-tight">{taller.nombre || "rym motors"}</p>
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  {taller.telefono && <span className="flex items-center gap-1"><Phone className="size-3" />{taller.telefono}</span>}
                  {taller.direccion && <span className="hidden items-center gap-1 truncate sm:flex"><MapPin className="size-3" />{taller.direccion}</span>}
                  {sucursales.length > 1 && (
                    <label className="flex items-center gap-1 font-medium text-foreground">
                      <span className="sr-only">Sucursal activa</span>
                      <select
                        aria-label="Cambiar sucursal"
                        value={taller.id}
                        disabled={cambiandoSucursal}
                        onChange={(event) => void cambiarSucursal(event.target.value)}
                        className="max-w-[190px] rounded-md border border-border bg-background px-2 py-1 text-xs"
                      >
                        {sucursales.map((s) => <option key={s.taller_id} value={s.taller_id}>{s.nombre}</option>)}
                      </select>
                    </label>
                  )}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <BuscadorGlobal tallerId={taller.id} />
              <AsistenteCampanita tallerId={taller.id} />
              <GuiaInicial tallerId={taller.id} nombreTaller={taller.nombre} />
              <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
                {traducir(taller.rol === "mecanico" ? "Mecánico" : "Dueño")}
              </span>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <Outlet />
        </main>
      </div>

      {/* Menú inferior (celular) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-background md:hidden">
        {seccionesVisibles.slice(0, 4).map((s) => (
          <Link key={s.to} to={s.to} activeOptions={{ exact: true }}
            className="flex flex-col items-center gap-1 py-2 text-[11px] font-medium text-muted-foreground"
            activeProps={{ className: "text-[#F97316]" }}>
            <s.icon className="size-5" />
            {"corto" in s ? traducir(s.corto) : traducir(s.label)}
          </Link>
        ))}
        <button onClick={() => setMasAbierto(true)} className="flex flex-col items-center gap-1 py-2 text-[11px] font-medium text-muted-foreground">
          <MoreHorizontal className="size-5" /> {traducir("Más")}
        </button>
      </nav>
      <Sheet open={masAbierto} onOpenChange={setMasAbierto}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader><SheetTitle className="flex items-center gap-2"><Menu className="size-4" /> {traducir("Más secciones")}</SheetTitle></SheetHeader>
          <div className="grid max-h-[65vh] gap-1 overflow-y-auto px-4 pb-6">
            {seccionesVisibles.slice(4).map((s) => (
              <Link key={s.to} to={s.to} onClick={() => setMasAbierto(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-3 font-medium hover:bg-muted"
                activeProps={{ className: "bg-accent text-accent-foreground" }}>
                <s.icon className="size-5" /> {traducir(s.label)}
              </Link>
            ))}
            {esSuperAdministrador && <Link to="/plataforma" onClick={() => setMasAbierto(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 font-medium hover:bg-muted"><ShieldCheck className="size-5" />Superadministrador</Link>}
            <button onClick={salir} className="flex items-center gap-3 rounded-lg px-3 py-3 font-medium text-destructive hover:bg-muted">
              <LogOut className="size-5" /> Cerrar sesión
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
