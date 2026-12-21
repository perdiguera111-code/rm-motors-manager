import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Package, Plus, Search, Pencil, Trash2, AlertTriangle, LoaderCircle, Save, History } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StockFluidos } from "@/components/StockFluidos";

export const Route = createFileRoute("/_authenticated/panel/stock")({
  head: () => ({ meta: [{ title: "Stock Â· R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: StockPage,
});

type Producto = { id: string; codigo: string | null; nombre: string; cantidad: number; stock_minimo: number; precio_costo: number; precio_venta: number };
type Formulario = { codigo: string; nombre: string; cantidad: string; stock_minimo: string; precio_costo: string; precio_venta: string };
const vacio: Formulario = { codigo: "", nombre: "", cantidad: "0", stock_minimo: "0", precio_costo: "0", precio_venta: "0" };
const money = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2 });

function StockPage() {
  const { data: taller } = useSuspenseQuery(miTallerQuery);
  const qc = useQueryClient();
¶»§q«^