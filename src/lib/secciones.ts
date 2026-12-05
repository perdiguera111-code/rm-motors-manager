import { Home, ClipboardList, Users, CalendarClock, Wallet, Package, Settings, ShieldCheck, QrCode } from "lucide-react";

export const SECCIONES = [
  { to: "/panel", label: "Inicio", icon: Home },
  { to: "/panel/ordenes", label: "Órdenes de Trabajo", corto: "Órdenes", icon: ClipboardList },
  { to: "/panel/garantias", label: "Garantías y Evidencias", corto: "Garantías", icon: ShieldCheck },
  { to: "/panel/clientes", label: "Clientes y Autos", corto: "Clientes", icon: Users },
  { to: "/panel/codigos-qr", label: "Inventario QR", corto: "QR", icon: QrCode },
  { to: "/panel/turnos", label: "Turnos", icon: CalendarClock },
  { to: "/panel/caja", label: "Caja", icon: Wallet },
  { to: "/panel/stock", label: "Stock", icon: Package },
  { to: "/panel/configuracion", label: "Configuración del Taller", corto: "Ajustes", icon: Settings },
] as const;
