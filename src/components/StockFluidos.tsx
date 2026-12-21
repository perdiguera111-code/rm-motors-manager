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
  id: string; producto_id: string; tipo_envase: "tambor" | "bidon" | "otro";
  capacidad_litros: number; litros_restantes: number; marca: string | null;
  color: string | null; identificador: string | null; activo: boolean;
  stock_productos?: { nombre: string } | null;
};
type Aviso = { id: string; titulo: string; mensaje: string; created_at: string; leido_en: string | null };
const db = supabase;
const litros = (value: number) => Number(value).toLocaleString("es-AR", { maximumFractionDigits: 2 });
const fecha = (value: string) => new Date(value).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });

export function StockFluidos({ tallerId }: { tallerId: string }) {
  const qc = useQueryClient();
  const [productoId, setProductoId] = useState("");
  const [tipo, setTipo] = useState<"tambor" | "bidon" | "otro">("tambor");
  const [capacidad, setCapacidad] = useState("200");
  const [inicial, setInicial] = useState("200¶»§q«^