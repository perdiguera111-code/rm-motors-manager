import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Save, Trash2, Printer, FileText } from "lucide-react";
import { toast } from "sonner";

type Item = { id: string; orden_id: string; tipo: string; descripcion: string; cantidad: number; precio_unitario: number };
type Order = { id: string; numero: number; fecha_ingreso: string; cliente_id: string | null; vehiculo_id: string | null; total: number };
type Vehicle = { patente: string; marca: string | null; modelo: string | null; km: number | null } | undefined;
type Workshop = { nombre?: string; telefono?: string | null; direccion?: string | null; logo_url?: string | null };
type Draft = { id?: string; tipo: string; descripcion: string; cantidad: string; precio: string };

const money = (value: number) => value.toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const safe = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export function PresupuestoEditor({ open, order, items, vehicle, workshop, onClose, onSaved }: {
  open: boolean; order: Order | null; items: Item[]; vehicle: Vehicle; workshop: Workshop;
  onClose: () => void; onSaved: () => Promise<void> | void;
}) {
  const [rows, setRows] = useState<Draft[]>([]);
  const [ivaActivo, setIvaActivo] = useState(false);
  const [ivaPorcentaje, setIvaPorcentaje] = useState("21");
  const [descuento, setDescuento] = useState("0");
  const [bonificacion, setBonificacion] = useState("0");
  const [observaciones, setObservaciones] = useState("");
  const [validez, setValidez] = useState("15");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !order) return;
    setRows(items.filter((item) => item.orden_id === order.id).map((item) => ({
      id: item.id, tipo: item.tipo, descripcion: item.descripcion,
      cantidad: String(item.cantidad), precio: String(item.precio_unitario),
    })));
    const record = order as Order & Record<string, unknown>;
    setIvaActivo(record.presupuesto_iva_activo === true);
    setIvaPorcentaje(String(record.presupuesto_iva_porcentaje ?? 21));
    setDescuento(String(record.presupuesto_descuento_porcentaje ?? 0));
    setBonificacion(String(record.presupuesto_bonificacion_porcentaje ?? 0));
    setObservaciones(String(record.presupuesto_observaciones ?? ""));
    setValidez(String(record.presupuesto_validez_dias ?? 15));
  }, [open, order, items]);

  const subtotal = useMemo(() => rows.reduce((sum, row) => sum + Math.max(0, Number(row.cantidad) || 0) * Math.max(0, Number(row.precio) || 0), 0), [rows]);
  const descuentoImporte = subtotal * Math.min(100, Math.max(0, Number(descuento) || 0)) / 100;
  const bonificacionImporte = subtotal * Math.min(100, Math.max(0, Number(bonificacion) || 0)) / 100;
  const base = Math.max(0, subtotal - descuentoImporte - bonificacionImporte);
  const ivaImporte = ivaActivo ? base * Math.min(100, Math.max(0, Number(ivaPorcentaje) || 0)) / 100 : 0;
  const total = Math.round((base + ivaImporte + Number.EPSILON) * 100) / 100;

  const addRow = (tipo = "mano_obra") => setRows((current) => [...current, { tipo, descripcion: "", cantidad: "1", precio: "" }]);
  const updateRow = (index: number, patch: Partial<Draft>) => setRows((current) => current.map((row, i) => i === index ? { ...row, ...patch } : row));

  async function save() {
    if (!order) return;
    for (const [index, row] of rows.entries()) {
      if (!row.descripcion.trim()) { toast.error(`Completá la descripción del renglón ${index + 1}.`); return; }
      const quantity = Number(row.cantidad), price = Number(row.precio);
      if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(price) || price < 0) { toast.error(`Revisá cantidad y precio del renglón ${index + 1}.`); return; }
    }
    const iva = Number(ivaPorcentaje), disc = Number(descuento), bon = Number(bonificacion), days = Number(validez);
    if (![iva, disc, bon].every((n) => Number.isFinite(n) && n >= 0 && n <= 100) || !Number.isInteger(days) || days < 1 || days > 365) {
      toast.error("Revisá los porcentajes (0 a 100) y la validez (1 a 365 días)."); return;
    }
    setSaving(true);
    try {
      const existing = new Map(items.filter((item) => item.orden_id === order.id).map((item) => [item.id, item]));
      const retained = new Set(rows.map((row) => row.id).filter(Boolean));
      const removed = [...existing.keys()].filter((id) => !retained.has(id));
      if (removed.length) {
        for (const id of removed) {
          const result = await supabase.from("orden_items").delete().eq("id", id).eq("orden_id", order.id);
          if (result.error) throw result.error;
        }
      }
      for (const row of rows) {
        const payload = { tipo: row.tipo, descripcion: row.descripcion.trim(), cantidad: Number(row.cantidad), precio_unitario: Number(row.precio) };
        if (row.id) {
          const { error } = await supabase.from("orden_items").update(payload).eq("id", row.id).eq("orden_id", order.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("orden_items").insert({ ...payload, orden_id: order.id });
          if (error) throw error;
        }
      }
      const orderTable = supabase.from("ordenes_trabajo") as unknown as {
        update: (values: {
          total: number;
          presupuesto_iva_activo: boolean;
          presupuesto_iva_porcentaje: number;
          presupuesto_descuento_porcentaje: number;
          presupuesto_bonificacion_porcentaje: number;
          presupuesto_observaciones: string | null;
          presupuesto_validez_dias: number;
        }) => {
          eq: (column: "id", value: string) => PromiseLike<{ error: { message: string } | null }>;
        };
      };
      const { error: orderError } = await orderTable.update({
        total,
        presupuesto_iva_activo: ivaActivo,
        presupuesto_iva_porcentaje: iva,
        presupuesto_descuento_porcentaje: disc,
        presupuesto_bonificacion_porcentaje: bon,
        presupuesto_observaciones: observaciones.trim() || null,
        presupuesto_validez_dias: days,
      }).eq("id", order.id);
      if (orderError) throw new Error(orderError.message);
      toast.success("Presupuesto guardado correctamente.");
      await onSaved();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el presupuesto.");
    } finally { setSaving(false); }
  }

  async function printPdf() {
    if (!order) return;
    const popup = window.open("", "_blank");
    if (!popup) { toast.error("Permití las ventanas emergentes para generar el PDF."); return; }
    const date = new Date().toLocaleDateString("es-AR");
    const expiry = new Date(Date.now() + Number(validez || 15) * 86400000).toLocaleDateString("es-AR");
    const client = order.cliente_id ? await supabase.from("clientes").select("nombre,telefono,email,direccion,dni_cuit").eq("id", order.cliente_id).maybeSingle() : { data: null };
    const rowsHtml = rows.map((row) => `<tr><td>${safe(row.descripcion)}</td><td>${safe(row.tipo.replaceAll("_", " "))}</td><td class="num">${safe(row.cantidad)}</td><td class="num">${money(Number(row.precio) || 0)}</td><td class="num">${money((Number(row.cantidad) || 0) * (Number(row.precio) || 0))}</td></tr>`).join("");
    popup.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Presupuesto ${order.numero} - R&M Motors</title><style>
      @page{size:A4;margin:16mm}*{box-sizing:border-box}body{font:12px Arial,sans-serif;color:#20242b;margin:0}header{display:flex;justify-content:space-between;border-bottom:3px solid #bd1e2d;padding-bottom:14px;margin-bottom:20px}h1{font-size:22px;margin:0 0 5px;color:#b51f2b}h2{font-size:14px;margin:18px 0 8px}.muted{color:#69717d}.meta{ text-align:right}.panel{background:#f4f5f7;padding:12px;border-radius:6px;margin:12px 0}table{width:100%;border-collapse:collapse;margin-top:12px}th{background:#272b32;color:#fff;text-align:left;padding:9px}td{padding:9px;border-bottom:1px solid #ddd}.num{text-align:right;white-space:nowrap}.totals{width:55%;margin:14px 0 0 auto}.totals td{border:0;padding:5px}.grand{font-size:17px;font-weight:bold;color:#b51f2b;border-top:2px solid #b51f2b!important}.notes{white-space:pre-wrap;min-height:40px}.footer{margin-top:35px;border-top:1px solid #ddd;padding-top:10px;color:#69717d;font-size:10px}@media print{button{display:none}}</style></head><body>
      <header><div>${workshop.logo_url ? `<img src="${safe(workshop.logo_url)}" alt="Logo del taller" style="max-width:150px;max-height:58px;object-fit:contain;margin-bottom:8px" />` : ""}<h1>R&amp;M MOTORS</h1><strong>${safe(workshop.nombre || "Taller mecánico")}</strong><div class="muted">${safe(workshop.direccion || "")}</div><div class="muted">${safe(workshop.telefono || "")}</div></div><div class="meta"><h2>PRESUPUESTO #${order.numero}</h2><div>Fecha: ${date}</div><div>Válido hasta: ${expiry}</div></div></header>
      <div class="panel"><strong>CLIENTE</strong><div>${safe(client.data?.nombre || "No informado")}</div><div>${safe(client.data?.telefono || "")} · ${safe(client.data?.email || "")}</div><div class="muted">${safe(client.data?.direccion || "")} ${safe(client.data?.dni_cuit || "")}</div><hr><strong>VEHÍCULO</strong><div>${safe([vehicle?.marca, vehicle?.modelo].filter(Boolean).join(" "))} · Patente: ${safe(vehicle?.patente || "No informada")}</div><div class="muted">Kilometraje: ${safe(vehicle?.km ?? "No informado")}</div></div>
      <table><thead><tr><th>Descripción</th><th>Tipo</th><th class="num">Cant.</th><th class="num">Precio unit.</th><th class="num">Importe</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="5">Sin conceptos</td></tr>'}</tbody></table>
      <table class="totals"><tbody><tr><td>Subtotal</td><td class="num">${money(subtotal)}</td></tr><tr><td>Descuento (${disc}%)</td><td class="num">-${money(descuentoImporte)}</td></tr><tr><td>Bonificación (${bon}%)</td><td class="num">-${money(bonificacionImporte)}</td></tr><tr><td>IVA ${ivaActivo ? `(${iva}%)` : "(No aplicado)"}</td><td class="num">${money(ivaImporte)}</td></tr><tr class="grand"><td>TOTAL</td><td class="num">${money(total)}</td></tr></tbody></table>
      <h2>OBSERVACIONES</h2><div class="notes">${safe(observaciones || "Sin observaciones.")}</div><div class="footer">R&amp;M Motors · Donde la pasión y la confianza se encuentran.</div><script>window.onload=()=>setTimeout(()=>window.print(),250)</script></body></html>`);
    popup.document.close();
  }

  return <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
    <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
      <DialogHeader><DialogTitle className="flex items-center gap-2"><FileText className="size-5 text-primary" /> Presupuesto completo · Orden #{order?.numero}</DialogTitle></DialogHeader>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => addRow("mano_obra")}><Plus className="size-4" /> Mano de obra</Button>
          <Button type="button" variant="outline" onClick={() => addRow("repuesto")}><Plus className="size-4" /> Repuesto</Button>
          <Button type="button" variant="outline" onClick={() => addRow("insumo")}><Plus className="size-4" /> Material / insumo</Button>
          <Button type="button" variant="outline" onClick={() => addRow("tercerizado")}><Plus className="size-4" /> Tercerizado</Button>
        </div>
        {rows.length === 0 && <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">Todavía no hay renglones. Agregá mano de obra, repuestos o materiales.</p>}
        {rows.map((row, index) => <div key={row.id || `new-${index}`} className="grid gap-2 rounded-lg border p-3 md:grid-cols-[1fr_145px_105px_145px_40px] md:items-end">
          <div className="space-y-1"><Label>Descripción</Label><Input value={row.descripcion} maxLength={180} onChange={(event) => updateRow(index, { descripcion: event.target.value })} placeholder="Descripción del trabajo o repuesto" /></div>
          <div className="space-y-1"><Label>Tipo</Label><select value={row.tipo} onChange={(event) => updateRow(index, { tipo: event.target.value })} className="h-10 w-full rounded-md border bg-background px-2 text-sm"><option value="mano_obra">Mano de obra</option><option value="repuesto">Repuesto</option><option value="insumo">Material / insumo</option><option value="tercerizado">Tercerizado</option><option value="otro">Otro</option></select></div>
          <div className="space-y-1"><Label>Cantidad</Label><Input type="number" min="0.01" step="0.01" value={row.cantidad} onChange={(event) => updateRow(index, { cantidad: event.target.value })} /></div>
          <div className="space-y-1"><Label>Precio unitario ($)</Label><Input type="number" min="0" step="0.01" value={row.precio} onChange={(event) => updateRow(index, { precio: event.target.value })} /></div>
          <Button type="button" size="icon" variant="ghost" className="text-destructive" aria-label="Eliminar renglón" onClick={() => setRows((current) => current.filter((_, i) => i !== index))}><Trash2 className="size-4" /></Button>
          <p className="text-right text-sm font-semibold md:col-span-5">Importe: {money((Number(row.cantidad) || 0) * (Number(row.precio) || 0))}</p>
        </div>)}
        <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 md:grid-cols-2">
          <div className="flex items-center gap-2"><input id="presupuesto-iva" type="checkbox" checked={ivaActivo} onChange={(event) => setIvaActivo(event.target.checked)} /><Label htmlFor="presupuesto-iva">Aplicar IVA</Label><Input aria-label="Porcentaje de IVA" className="max-w-24" type="number" min="0" max="100" value={ivaPorcentaje} onChange={(event) => setIvaPorcentaje(event.target.value)} /><span className="text-sm">%</span></div>
          <div className="space-y-1"><Label>Descuento (%)</Label><Input type="number" min="0" max="100" value={descuento} onChange={(event) => setDescuento(event.target.value)} /></div>
          <div className="space-y-1"><Label>Bonificación (%)</Label><Input type="number" min="0" max="100" value={bonificacion} onChange={(event) => setBonificacion(event.target.value)} /></div>
          <div className="space-y-1"><Label>Validez (días)</Label><Input type="number" min="1" max="365" value={validez} onChange={(event) => setValidez(event.target.value)} /></div>
          <div className="space-y-1 md:col-span-2"><Label>Observaciones</Label><Textarea rows={2} value={observaciones} onChange={(event) => setObservaciones(event.target.value)} placeholder="Condiciones, aclaraciones o notas para el cliente…" /></div>
        </div>
        <div className="ml-auto max-w-sm space-y-1 rounded-lg bg-muted p-4 text-sm">
          <div className="flex justify-between"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
          <div className="flex justify-between"><span>Descuento</span><span>-{money(descuentoImporte)}</span></div>
          <div className="flex justify-between"><span>Bonificación</span><span>-{money(bonificacionImporte)}</span></div>
          <div className="flex justify-between"><span>IVA {ivaActivo ? `(${ivaPorcentaje}%)` : "(desactivado)"}</span><span>{money(ivaImporte)}</span></div>
          <div className="flex justify-between border-t pt-2 text-lg font-bold"><span>Total</span><span>{money(total)}</span></div>
        </div>
        <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" onClick={printPdf} disabled={!order}><Printer className="size-4" /> Imprimir / Guardar PDF</Button><Button type="button" onClick={save} disabled={saving || !order}>{saving ? "Guardando…" : <><Save className="size-4" /> Guardar presupuesto</>}</Button></div>
      </div>
    </DialogContent>
  </Dialog>;
}
