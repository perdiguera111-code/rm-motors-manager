import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, BellRing, CalendarClock, Car, CircleAlert, ClipboardList, Package, Wallet, Wrench, ArrowRight, LoaderCircle } from "lucide-react";
import { asistenteResumenQuery, obtenerNombreAsistente, type AlertaAsistente } from "@/lib/asistente";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

function formatoDinero(valor: number) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(valor);
}

function iconoAlerta(alerta: AlertaAsistente) {
  if (alerta.regla.startsWith("stock")) return Package;
  if (alerta.regla.startsWith("turno")) return CalendarClock;
  if (alerta.regla.startsWith("cliente")) return Bell;
  if (alerta.regla.startsWith("vehiculo") || alerta.regla.startsWith("reincidencia")) return Car;
  if (alerta.regla.startsWith("deuda")) return Wallet;
  return ClipboardList;
}

export function AsistenteCampanita({ tallerId }: { tallerId: string }) {
  const { data } = useQuery({ ...asistenteResumenQuery(tallerId), enabled: Boolean(tallerId) });
  const { data: reclamosPendientes = 0 } = useQuery({
    queryKey: ["notificaciones-garantia", tallerId],
    enabled: Boolean(tallerId),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { count, error } = await supabase.from("reclamos_garantia")
        .select("id", { count: "exact", hea¶»§q«^