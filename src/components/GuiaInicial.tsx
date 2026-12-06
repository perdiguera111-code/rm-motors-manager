import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { BookOpen, ChevronLeft, ChevronRight, CircleCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";

type Props = { tallerId: string };

const PASOS = [
  {
    titulo: "Configurá tu taller",
    descripcion: "Revisá el nombre, los datos de contacto, la dirección y el logo. Esa información identifica al taller en la plataforma y en los documentos que emitas.",
    destino: "/panel/configuracion" as const,
    accion: "Ir a configuración",
  },
  {
    titulo: "Cargá clientes y vehículos",
    descripcion: "Creá la ficha de cada cliente y asociá sus vehículos. Completá patente, marca, modelo y los datos disponibles para mantener ordenada la información.",
    destino: "/panel/clientes" as const,
    accion: "Ver clientes y vehículos",
  },
  {
    titulo: "Administrá los códigos QR",
    descripcion: "Cargá tus códigos QR disponibles y asigná cada uno al vehículo u orden correspondiente. Antes de entregarlo, comprobá que abra el seguimiento correcto.",
    destino: "/panel/codigos-qr" as const,
    accion: "Ir al inventario QR",
  },
  {
    titulo: "Organizá los turnos",
    descripcion: "Usá la agenda para registrar los ingresos y las visitas previstas. Así podés anticipar el trabajo del taller.",
    destino: "/panel/turnos" as const,
    accion: "Abrir turnos",
  },
  {
    titulo: "Creá órdenes y presupuestos",
    descripcion: "Registrá el trabajo que ingresa, detallá las tareas y los repuestos, y mantené actualizado el estado de la reparación. Revisá siempre los importes antes de confirmar o imprimir un presupuesto.",
    destino: "/panel/ordenes" as const,
    accion: "Ir a órdenes de trabajo",
  },
  {
    titulo: "Controlá el stock",
    descripcion: "Registrá los repuestos y sus cantidades para tener una referencia del material disponible en el taller.",
    destino: "/panel/stock" as const,
    accion: "Abrir stock",
  },
  {
    titulo: "Registrá los movimientos de caja",
    descripcion: "Cargá ingresos y egresos para consultar los movimientos y el saldo registrado.",
    destino: "/panel/caja" as const,
    accion: "Abrir caja",
  },
  {
    titulo: "Gestioná garantías y evidencias",
    descripcion: "Consultá los certificados y la información de respaldo de los trabajos para dar seguimiento a las garantías.",
    destino: "/panel/garantias" as const,
    accion: "Ver garantías",
  },
] as const;

export function GuiaInicial({ tallerId }: Props) {
  const navigate = useNavigate();
  const [abierta, setAbierta] = useState(false);
  const [pasoActual, setPasoActual] = useState(0);
  const [usuarioId, setUsuarioId] = useState<string | null>(null);
  const [lista, setLista] = useState(false);

  const storageKey = useMemo(
    () => (usuarioId ? `rm-motors-guia-v2:${usuarioId}:${tallerId}` : null),
    [usuarioId, tallerId],
  );

  useEffect(() => {
    let activa = true;
    supabase.auth.getUser().then(({ data, error }) => {
      if (!activa) return;
      if (error || !data.user) {
        setLista(true);
        return;
      }
      setUsuarioId(data.user.id);
      setLista(true);
    }).catch(() => {
      if (activa) setLista(true);
    });
    return () => { activa = false; };
  }, []);

  useEffect(() => {
    if (!lista || !storageKey) return;
    try {
      setAbierta(window.localStorage.getItem(storageKey) !== "vista");
    } catch {
      setAbierta(false);
    }
  }, [lista, storageKey]);

  function cerrar() {
    if (storageKey) {
      try { window.localStorage.setItem(storageKey, "vista"); } catch { /* La guía sigue disponible durante esta sesión. */ }
    }
    setAbierta(false);
    setPasoActual(0);
  }

  function abrir() {
    setPasoActual(0);
    setAbierta(true);
  }

  const paso = PASOS[pasoActual];

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={abrir} className="shrink-0 gap-2">
        <BookOpen className="size-4" />
        Guía
      </Button>
      <Dialog open={abierta} onOpenChange={(open) => { if (!open) cerrar(); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-primary">Primeros pasos · R&M Motors</span>
              <span className="text-xs text-muted-foreground">{pasoActual + 1} de {PASOS.length}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${((pasoActual + 1) / PASOS.length) * 100}%` }} />
            </div>
            <DialogTitle className="pt-3 font-display text-xl">{paso.titulo}</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">{paso.descripcion}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5 py-2">
            {PASOS.map((item, index) => (
              <span key={item.titulo} className={`size-2 rounded-full ${index === pasoActual ? "bg-primary" : index < pasoActual ? "bg-primary/45" : "bg-muted"}`} />
            ))}
          </div>
          <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Button type="button" variant="ghost" onClick={cerrar} className="text-muted-foreground">
              <X className="mr-2 size-4" /> Omitir guía
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" disabled={pasoActual === 0} onClick={() => setPasoActual((n) => Math.max(0, n - 1))}>
                <ChevronLeft className="mr-1 size-4" /> Atrás
              </Button>
              {pasoActual < PASOS.length - 1 ? (
                <Button type="button" onClick={() => setPasoActual((n) => Math.min(PASOS.length - 1, n + 1))}>
                  Siguiente <ChevronRight className="ml-1 size-4" />
                </Button>
              ) : (
                <Button type="button" onClick={cerrar}>
                  <CircleCheck className="mr-2 size-4" /> Terminar
                </Button>
              )}
            </div>
          </div>
          <Button type="button" variant="link" className="h-auto justify-center p-0 text-sm" onClick={() => { cerrar(); void navigate({ to: paso.destino }); }}>
            {paso.accion}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
