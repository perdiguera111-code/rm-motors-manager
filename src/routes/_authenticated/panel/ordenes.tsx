import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Fragment, useEffect, useMemo, useState } from "react";
import {
  ClipboardList, Plus, Car, CalendarDays, Gauge, ArrowRight, LoaderCircle,
  Clock3, History, Wrench, Save, CalendarClock, Trash2, Calculator, Search, Printer, LayoutList, LayoutGrid, Columns3,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { miTallerQuery } from "@/lib/taller";
import { puedeCambiarEstadoOrden, type EstadoOrden } from "@/lib/ordenes-trabajo";
import {
  ETIQUETAS_ESTADO_REPARACION,
  type EstadoReparacion,
} from "@/lib/seguimiento";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/panel/ordenes")({
  head: () => ({ meta: [{ title: "Ã“rdenes de Trabajo Â· R&M Motors" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(miTallerQuery),
  component: OrdenesPage,
  errorComponent: ({ error, reset }) => (
    <div className="mx-auto max-w-xl space-y-3 rounded-xl border border-destructive/40 bg-card p-6">
      <h1 className="font-display text-xl font-bold">No se¶»§q«^t ¡Ù…±½È¤€ôøÙ…±½È¹Ñ½1½…±•1½Ý•É…Í” ‰•Ìˆ¤¹¥¹±Õ‘•Ì¡Ä¤¤ì(€€€ô¤ì(€ô°m½É‘•¹•Ì°Ù•¡¥Õ±½Ì°‰ÕÍÅÕ•‘…=É‘•¸°•ÍÑ…‘½¥±ÑÉ½t¤ì(€½¹ÍÐ…É…¹‘¼€ô½É‘•¹•ÍEÕ•Éä¹¥Í1½…‘¥¹œñðÙ•¡¥Õ±½ÍEÕ•Éä¹¥Í1½…‘¥¹œñðÉ•Á…É…¥½¹•ÍEÕ•Éä¹¥Í1½…‘¥¹œñð¥Ñ•µÍ=É‘•¹EÕ•Éä¹¥Í1½…‘¥¹œñðÁÉ•ÍÕÁÕ•ÍÑ½ÍY¥¹Õ±…‘½ÍEÕ•Éä¹¥Í1½…‘¥¹œñðÁ…½Í=É‘•¹EÕ•Éä¹¥Í1½…‘¥¹œì(€½¹ÍÐ•ÉÉ½È€ô½É‘•¹•ÍEÕ•Éä¹•ÉÉ½È€üüÙ•¡¥Õ±½ÍEÕ•Éä¹•ÉÉ½È€üüÉ•Á…É…¥½¹•ÍEÕ•Éä¹•ÉÉ½È€üü¥Ñ•µÍ=É‘•¹EÕ•Éä¹•ÉÉ½È€üüÁÉ•ÍÕÁÕ•ÍÑ½ÍY¥¹Õ±…‘½ÍEÕ•Éä¹•ÉÉ½È€üüÁ…½Í=É‘•¹EÕ•Éä¹•ÉÉ½Èì(€½¹ÍÐ¡¥ÍÑ½É¥…±Y•¡¥Õ±¼€ôÙ•¡¥Õ±½%(€€€€ü½É‘•¹•Ì¹™¥±Ñ•È ¡½É‘•¸¤€ôø½É‘•¸¹Ù•¡¥Õ±½}¥€ôôôÙ•¡¥Õ±½%¤¹Í±¥” À°€Ð¤(€€€€èmtì(€½¹ÍÐÁ…±…‰É…ÍAÉ½‰±•µ„€ô‘•ÍÉ¥Á¥½¸¹Ñ½1½…±•1½Ý•É…Í” ‰•Ìˆ¤¹¹½Éµ…±¥é” ‰9ˆ¤¹É•Á±…” ½mqÔÀÌÀÀµqÔÀÌÙ™t½œ°€ˆˆ¤¹ÍÁ±¥Ð ½my„µèÀ´åt¬¼¤¹™¥±Ñ•È ¡À¤€ôøÀ¹±•¹Ñ €øô€Ð€˜˜€…l‰Á…É„ˆ°€‰¡…”ˆ°€‰•ÍÑ”ˆ°€‰•ÍÑ„ˆ°€‰Ñ¥•¹”ˆ°€‰Ù•¡¥Õ±¼ˆ°€‰…ÕÑ¼ˆ°€‰Õ…¹‘¼‰t¹¥¹±Õ‘•Ì¡À¤¤ì(€½¹ÍÐ½É‘•¹•ÍA…É…5½ÍÑÉ…È€ôÙ¥ÍÑ…=É‘•¹•Ì€ôôô€‰Ñ…‰±•É¼ˆ€ül¸¸¹½É‘•¹•Í¥±ÑÉ…‘…Ít¹Í½ÉÐ ¡„°ˆ¤€ôøMQ=L¹¥¹‘•á=˜¡„¹•ÍÑ…‘¼…ÌÍÑ…‘½=É‘•¸¤€´MQ=L¹¥¹‘•á=˜¡ˆ¹•ÍÑ…‘¼…ÌÍÑ…‘½=É‘•¸¤¤€è½É‘•¹•Í¥±ÑÉ…‘…Ìì(€½¹ÍÐ…Í½ÍM¥µ¥±…É•Ì€ôÁ…±…‰É…ÍAÉ½‰±•µ„¹±•¹Ñ €ø€À(€€€€ü½É‘•¹•Ì¹™¥±Ñ•È ¡½É‘•¸¤€ôø½É‘•¸¹Ù•¡¥Õ±½}¥€˜˜½É‘•¸¹Ù•¡¥Õ±½}¥€„ôôÙ•¡¥Õ±½%€˜˜½É‘•¸¹‘•ÍÉ¥Á¥½¸¤(€€€€€€¹µ…À ¡½É‘•¸¤€ôøì(€€€€€€€½¹ÍÐÑ•áÑ¼€ô€¡½É‘•¸¹‘•ÍÉ¥Á¥½¸€üü€ˆˆ¤¹Ñ½1½…±•1½Ý•É…Í” ‰•Ìˆ¤¹¹½Éµ…±¥é” ‰9ˆ¤¹É•Á±…” ½mqÔÀÌÀÀµqÔÀÌÙ™t½œ°€ˆˆ¤ì(€€€€€€€½¹ÍÐ½¥¹¥‘•¹¥…Ì€ôÁ…±…‰É…ÍAÉ½‰±•µ„¹™¥±Ñ•È ¡Á…±…‰É„¤€ôøÑ•áÑ¼¹¥¹±Õ‘•Ì¡Á…±…‰É„¤¤¹±•¹Ñ ì(€€€€€€€É•ÑÕÉ¸ì½É’ÚîÆ­y×‚ƒãÂçVÖ&W"†WfVçBçF&vWBçfÇVR’ÇÂã’Ò—ÒóãÂöÆ&VÃãÆÆ&VÂ6Æ74æÖSÒ&fÆW‚—FV×2Ö6VçFW"vÓãRFW‡B×‡2FW‡BÖ×WFVBÖf÷&Vw&÷VæB#ä6÷7Fò–çFW&æòÄ–çWB&–ÖÆ&VÃÒ$6÷7Fò–çFW&æò"6Æ74æÖSÒ&‚Ó‚rÓ#‚"G—SÒ&çVÖ&W""Ö–ãÒ#"7FWÒ#ã"fÇVS×¶—FVÒæ6÷7Fõ÷Væ—F&–÷Òöä6†ævS×²†WfVçB’Óâ7GVÆ—¦$—FVÔ6÷7Fò†—FVÒæ¶W’Â²6÷7Fõ÷Væ—F&–ó¢ÖF‚æÖ‚ƒÂçVÖ&W"†WfVçBçF&vWBçfÇVR’ÇÂ’Ò—ÒóãÂöÆ&VÃà¢ÆÆ&VÂ6Æ74æÖSÒ&fÆW‚—FV×2Ö6VçFW"vÓãRFW‡B×‡2#ãÆ–çWBG—SÒ&6†V6¶&÷‚"6†V6¶VC×¶—FVÒæ6ö×ÆWFF÷Òöä6†ævS×²†WfVçB’Óâ7GVÆ—¦$—FVÔ6÷7Fò†—FVÒæ¶W’Â²6ö×ÆWFFó¢WfVçBçF&vWBæ6†V6¶VBÒ—Òóâ&VÆ—¦FóÂöÆ&VÃà¢ÂöF—cà¢ÂöF—câ—Ð¢ÂöF—cçÐ¢ÆF—b6Æ74æÖSÒ&fÆW‚§W7F–g’×7F'BBÓ"#ãÄ'WGFöâG—SÒ&'WGFöâ"f&–çCÒ&÷WFÆ–æR"öä6Æ–6³×¶w&Vv$—FVÔ6÷7F÷ÓãÅÇW26Æ74æÖSÒ'6—¦RÓB"óâw&Vv"&VævÌ;6ãÂô'WGFöããÂöF—cà¢ÆF—b6Æ74æÖSÒ&w&–BvÓ"&÷VæFVBÖÆr&rÖ×WFVBócÓ26Ó¦w&–BÖ6öÇ2Ó"Æs¦w&–BÖ6öÇ2ÓB#ãÆF—cãÇ6Æ74æÖSÒ'FW‡B×‡2FW‡BÖ×WFVBÖf÷&Vw&÷VæB#ä6÷7FòW7F–ÖFóÂ÷ãÇ6Æ74æÖSÒ&föçB×6VÖ–&öÆB#ç¶ÖöæW’‡F÷FÄ6÷7F÷4&÷'&F÷"—ÓÂ÷ãÂöF—cãÆF—cãÇ6Æ74æÖSÒ'FW‡B×‡2FW‡BÖ×WFVBÖf÷&Vw&÷VæB#ç¶W4÷&FVäFU&W7WVW7Fòò%7V'F÷FÂFR6öæ6WF÷2"¢%&V6–òFRfVçF'ÓÂ÷ãÇ6Æ74æÖSÒ&föçB×6VÖ–&öÆB#ç¶ÖöæW’‡F÷FÅfVçF&÷'&F÷"—ÓÂ÷ãÂöF—cç¶W4÷&FVäFU&W7WVW7FòbcÆF—cãÇ6Æ74æÖSÒ'FW‡B×‡2FW‡BÖ×WFVBÖf÷&Vw&÷VæB#åF÷FÂ&ö&FóÂ÷ãÇ6Æ74æÖSÒ&föçB×6VÖ–&öÆB#ç¶ÖöæW’†÷&FVå&6÷7F÷3òçF÷FÂóò—ÓÂ÷ãÂöF—cçÓÆF—cãÇ6Æ74æÖSÒ'FW‡B×‡2FW‡BÖ×WFVBÖf÷&Vw&÷VæB#äÖ&v[kºwµç