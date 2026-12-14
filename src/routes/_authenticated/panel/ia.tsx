import { createFileRoute, redirect } from "@tanstack/react-router";

// Compatibilidad con enlaces guardados: el antiguo módulo de IA ahora redirige al Asistente.
export const Route = createFileRoute("/_authenticated/panel/ia")({
  beforeLoad: () => { throw redirect({ to: "/panel/asistente" }); },
  component: () => null,
});
