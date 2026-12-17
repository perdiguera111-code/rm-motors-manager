import { Home, ClipboardList, Users, CalendarClock, Wallet, Package, Settings, ShieldCheck, CreditCard, ExternalLink, FileText, QrCode, Activity, BellRing, ClipboardCheck, Wrench, History, Trash2, UserCog, Tags } from "lucide-react";

// Navegación priorizada para el trabajo diario del taller.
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

  // Se conservan en el catálogo de rutas para accesos internos desde Configuración,
  // pero se excluyen del menú principal.
  { to: "/panel/empleados", label: "Empleados y permisos", corto: "Empleados", icon: UserCog },
  { to: "/panel/auditoria", label: "Auditoría de sucursales", corto: "Auditoría", icon: History },
  { to: "/panel/facturacion", label: "Mi plan y pagos", corto: "Mi plan", icon: CreditCard },
] as const;

export const SECCIONES_CONFIGURACION = new Set<string>([
  "/panel/empleados",
  "/panel/auditoria",
  "/panel/facturacion",
]);

// Secciones administrativas reservadas a propietarios y encargados con acceso completo.
export const SECCIONES_SOLO_DUENO = new Set<string>([
  "/panel/revisiones",
  "/panel/caja",
  "/panel/stock",
  "/panel/configuracion",
  "/panel/empleados",
  "/panel/auditoria",
  "/panel/papelera",
  "/panel/facturacion",
  "/panel/codigos-qr",
]);
