import { Home, ClipboardList, Users, CalendarClock, Wallet, Package, Settings, ShieldCheck, CreditCard, BrainCircuit, BookOpen, FileText, QrCode } from "lucide-react";

export const SECCIONES = [
  { to: "/panel", label: "Inicio", icon: Home },
  { to: "/panel/ordenes", label: "Órdenes de Trabajo", corto: "Órdenes", icon: ClipboardList },
  { to: "/panel/presupuestos", label: "Presupuestos", corto: "Presupuestos", icon: FileText },
  { to: "/panel/codigos-qr", label: "Gestión de códigos QR", corto: "Códigos QR", icon: QrCode },
  { to: "/panel/garantias", label: "Garantías y Evidencias", corto: "Garantías", icon: ShieldCheck },
  { to: "/panel/ia", label: "R&M AI", corto: "R&M AI", icon: BrainCircuit },
  { to: "/panel/biblioteca-tecnica", label: "Biblioteca técnica Toyota", corto: "Biblioteca", icon: BookOpen },
  { to: "/panel/clientes", label: "Clientes y Autos", corto: "Clientes", icon: Users },
  { to: "/panel/turnos", label: "Turnos", icon: CalendarClock },
  { to: "/panel/caja", label: "Caja", icon: Wallet },
  { to: "/panel/stock", label: "Stock", icon: Package },
  { to: "/panel/configuracion", label: "Configuración del Taller", corto: "Ajustes", icon: Settings },
  { to: "/panel/facturacion", label: "Mi plan y pagos", corto: "Mi plan", icon: CreditCard },
] as const;
