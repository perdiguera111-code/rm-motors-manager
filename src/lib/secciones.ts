import { Home, ClipboardList, Users, CalendarClock, Wallet, Package, Settings, ShieldCheck, BrainCircuit, ExternalLink, FileText, QrCode, Activity, BellRing, ClipboardCheck, Wrench, History, Trash2, Tags } from "lucide-react";

// Navegación ordenada por frecuencia de uso: primero el trabajo diario,
// luego las herramientas operativas y al final las opciones administrativas.
export const SECCIONES = [
  { to: "/panel", label: "Inicio", icon: Home },
  { to: "/panel/presupuestos", label: "Presupuestos", corto: "Presupuestos", icon: FileText },
  { to: "/panel/ordenes", label: "Órdenes de Trabajo", corto: "Órdenes", icon: ClipboardList },
  { to: "/panel/revisiones", label: "Hoja de trabajo", corto: "Hoja trabajo", icon: ClipboardCheck },
  { to: "/panel/caja", label: "Caja", icon: Wallet },
  { to: "/panel/stock", label: "Stock", icon: Package },

  { to: "/panel/clientes", label: "Clientes y vehículos", corto: "Clientes", icon: Users },
  { to: "/panel/turnos", label: "Turnos", icon: CalendarClock },
  { to: "/panel/ia", label: "R&M Asistente", corto: "Asistente", icon: BellRing },
  { to: "/panel/garantias", label: "Garantías y Evidencias", corto: "Garantías", icon: ShieldCheck },
  { to: "/panel/diagnostico", label: "Diagnóstico automotor", corto: "Diagnóstico", icon: Activity },
  { to: "/panel/herramientas-mecanico", label: "Herramientas del mecánico", corto: "Herramientas", icon: Wrench },
  { to: "/panel/historial", label: "Historial del taller", corto: "Historial", icon: History },
  { to: "/panel/pegatinas", label: "Pegatinas", corto: "Pegatinas", icon: Tags },
  { to: "/panel/codigos-qr", label: "Gestión de códigos QR", corto: "Códigos QR", icon: QrCode },
  { to: "/panel/herramientas-externas", label: "Herramientas externas", corto: "Enlaces", icon: ExternalLink },
  { to: "/panel/papelera", label: "Papelera de reciclaje", corto: "Papelera", icon: Trash2 },
  { to: "/panel/configuracion", label: "Configuración del Taller", corto: "Ajustes", icon: Settings },
] as const;

// Secciones administrativas reservadas a propietarios y encargados con acceso completo.
export const SECCIONES_SOLO_DUENO = new Set<string>([
  "/panel/revisiones",
  "/panel/caja",
  "/panel/stock",
  "/panel/configuracion",
  "/panel/papelera",
  "/panel/codigos-qr",
]);
