import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, Droplets, LoaderCircle, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/stock-publico/$token")({
  head: () => ({ meta: [{ title: "Registro de fluidos Â· R&M Motors" }] }),
  component: StockPublicoPage,
});

type Empleado = { id: string; nombre: string };
type Envase = { id: string; producto: string; tipo: string; capacidad: number; restante: number; marca: string | null; color: string | null; identificador: string | null };
type DatosQR = { taller: string; empleados: Empleado[]; envases: Envase[] };
const db = supabase;
const numero = (value: number) => Number(value).toLocaleString("es-AR", { maximumFractionDigits: 2 });

function StockPublicoPage() {
  const { token } = Route.useParams();
  const [envaseId, setEnvaseId] = useState("");
  const [litros, setLitros] = useState("");
  const [patente, setPatente] = useState("");
  const [empleadoId, setEmpleadoId] = useState("");
  const [confirmado, setConfirmado] = useState(false);
  const [resultado, setResultado] = useState<{ orden_vinculada?: boolean; patente_ambigua?: boolean }>({});

  const datos = useQuery({
    queryKey: ["stock-qr-p¶»§q«^