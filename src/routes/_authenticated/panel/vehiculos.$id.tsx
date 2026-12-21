import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, Camera, ClipboardList, ExternalLink, MessageCircle, Printer, Trash2, ImagePlus } from "lucide-react";
import { vehiculoQuery } from "@/lib/clientes";
import { miTallerQuery } from "@/lib/taller";
import { linkWhatsApp } from "@/lib/whatsapp";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/panel/vehiculos/$id")({
  head: () => ({ meta: [{ title: "Ficha del veh√≠culo ¬∑ R&M Motors" }] }),
  loader: async ({ context, params }) => {
    const v = await context.queryClient.ensureQueryData(vehiculoQuery(params.id));
    if (!v) throw notFound();
  },
  component: FichaVehiculo,
  errorComponent: ({ error }) => <p className="text-destructive">{error instanceof Error ? error.message : "Error al cargar"}</p>,
  notFoundComponent: () => (
    <div className="space-y-3"><p>No encontramos ese veh√≠culo.</p><Link to="/panel/clientes" className="text-primary underline">Volver a Clientes y veh√≠culos</Link></div>
  ),
});

const ESTADOS: Record<string, string> = { pendiente: "Pendiente", recibido: "Veh√≠culo recibido", diagnostico: "En diagn√≥stico", esperando_auto∂ªßq´^