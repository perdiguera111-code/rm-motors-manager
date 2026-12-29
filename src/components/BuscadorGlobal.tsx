import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Search, FileText, ClipboardList, CarFront, Users, LoaderCircle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

type Resultado = { tipo: "vehiculo" | "orden" | "presupuesto" | "cliente"; titulo: string; detalle: string; to: string; icono: typeof CarFront; clave: string };

export function BuscadorGlobal({ tallerId }: { tallerId: string }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const termino = texto.trim();
  const digitos = termino.replace(/\D/g, "");
  useEffect(() => {
    const manejarAtajo = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setAbierto(true);
      }
    };
    window.addEventListener("keydown", manejarAtajo);
    return () => window.removeEventListener("keydown", manejarAtajo);
  }, []);

  const busqueda = useQuery({
    queryKey: ["buscador-global", tallerId, termino],
    enabled: abierto && termino.length >= 2 && Boolean(tallerId),
    staleTime: 10_000,
    queryFn: async (): Promise<Resultado[]> => {
      const patron = `%${termino}%`;
      const numero = Number(digitos);
      const numeroSeguro = digitos.length > 0 && Number.isSafeInteger(numero);
      const [vehiculosRes, clientesNombreRes, clientesTelefonoRes, ordenesRes, presupuestosPatenteRes, presupuestosClienteRes] = await Promise.all([
        supabase.from("vehiculos").select("id,patente,marca,modelo,cliente:clientes(nombre)").eq("taller_id", tallerId).ilike("patente", patron).limit(6),
        supabase.from("clientes").select("id,nombre,telefono").eq("taller_id", tallerId).ilike("nombre", patron).limit(6),
        supabase.from("clientes").select("id,nombre,telefono").eq("taller_id", tallerId).ilike("telefono", patron).limit(6),
        numeroSeguro ? supabase.from("ordenes_trabajo").select("id,numero,descripcion,estado").eq("taller_id", tallerId).eq("numero", numero).limit(4) : supabase.from("ordenes_trabajo").select("id,numero,descripcion,estado").eq("taller_id", tallerId).ilike("descripcion", patron).limit(4),
        numeroSeguro ? supabase.from("presupuestos").select("id,numero,cliente_nombre,patente,estado").eq("taller_id", tallerId).eq("numero", numero).limit(4) : supabase.from("presupuestos").select("id,numero,cliente_nombre,patente,estado").eq("taller_id", tallerId).ilike("patente", patron).limit(4),
        numeroSeguro ? Promise.resolve({ data: [], error: null }) : supabase.from("presupuestos").select("id,numero,cliente_nombre,patente,estado").eq("taller_id", tallerId).ilike("cliente_nombre", patron).limit(4),
      ]);
      const error = vehiculosRes.error ?? clientesNombreRes.error ?? clientesTelefonoRes.error ?? ordenesRes.error ?? presupuestosPatenteRes.error ?? presupuestosClienteRes.error;
      if (error) throw error;
      const resultados: Resultado[] = [];
      for (const v of vehiculosRes.data ?? []) {
        const cliente = Array.isArray(v.cliente) ? v.cliente[0]?.nombre : v.cliente?.nombre;
        resultados.push({ tipo: "vehiculo", titulo: [v.patente, v.marca, v.modelo].filter(Boolean).join(" · "), detalle: cliente ? `Cliente: ${cliente}` : "Vehículo registrado", to: `/panel/vehiculos/${v.id}`, icono: CarFront, clave: `v-${v.id}` });
      }
      const clientesUnicos = new Map([...(clientesNombreRes.data ?? []), ...(clientesTelefonoRes.data ?? [])].map((cliente) => [cliente.id, cliente]));
      for (const cliente of clientesUnicos.values()) resultados.push({ tipo: "cliente", titulo: cliente.nombre, detalle: cliente.telefono ? `Teléfono: ${cliente.telefono}` : "Cliente registrado", to: "/panel/clientes", icono: Users, clave: `c-${cliente.id}` });
      for (const o of ordenesRes.data ?? []) resultados.push({ tipo: "orden", titulo: `Orden de trabajo #${o.numero}`, detalle: [o.estado, o.descripcion].filter(Boolean).join(" · "), to: "/panel/ordenes", icono: ClipboardList, clave: `o-${o.id}` });
      const presupuestosUnicos = new Map([...(presupuestosPatenteRes.data ?? []), ...(presupuestosClienteRes.data ?? [])].map((presupuesto) => [presupuesto.id, presupuesto]));
      for (const p of presupuestosUnicos.values()) resultados.push({ tipo: "presupuesto", titulo: `Presupuesto #${p.numero}`, detalle: [p.cliente_nombre, p.patente, p.estado].filter(Boolean).join(" · "), to: "/panel/presupuestos", icono: FileText, clave: `p-${p.id}` });
      return resultados;
    },
  });
  const resultados = useMemo(() => busqueda.data ?? [], [busqueda.data]);

  return <>
    <button type="button" onClick={() => setAbierto(true)} aria-label="Buscar en todo el taller" className="hidden h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm text-muted-foreground transition hover:bg-accent sm:flex">
      <Search className="size-4" /><span>Buscar en R&M…</span><kbd className="ml-2 rounded border px-1.5 py-0.5 text-[10px]">Ctrl K</kbd>
    </button>
    <button type="button" onClick={() => setAbierto(true)} aria-label="Buscar" className="grid size-10 place-items-center rounded-lg border sm:hidden"><Search className="size-4" /></button>
    <Dialog open={abierto} onOpenChange={(next) => { setAbierto(next); if (!next) setTexto(""); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>Buscar en todo el taller</DialogTitle><DialogDescription>Buscá por patente, nombre, teléfono, número de OT o presupuesto.</DialogDescription></DialogHeader>
        <Input autoFocus value={texto} onChange={(event) => setTexto(event.target.value)} placeholder="Ej.: ATS053, Cristian o 14…" />
        {termino.length < 2 ? <p className="py-5 text-center text-sm text-muted-foreground">Escribí al menos 2 caracteres para comenzar.</p>
          : busqueda.isFetching ? <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" /> Buscando…</div>
          : busqueda.error ? <p role="alert" className="py-4 text-sm text-destructive">No se pudo completar la búsqueda. Revisá la conexión e intentá de nuevo.</p>
          : resultados.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No encontramos coincidencias en este taller.</p>
          : <div className="space-y-1">{resultados.map((r) => <Link key={r.clave} to={r.to} onClick={() => setAbierto(false)} className="flex items-start gap-3 rounded-lg border border-transparent p-3 transition hover:border-border hover:bg-accent">
            <r.icono className="mt-0.5 size-5 shrink-0 text-primary" /><span className="min-w-0"><span className="block truncate text-sm font-semibold">{r.titulo}</span><span className="block truncate text-xs text-muted-foreground">{r.detalle}</span></span><span className="ml-auto shrink-0 text-[10px] uppercase text-muted-foreground">{r.tipo}</span>
          </Link>)}</div>}
      </DialogContent>
    </Dialog>
  </>;
}
