import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { LockKeyhole, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { miTallerQuery } from "@/lib/taller";

export const Route = createFileRoute("/_authenticated/configurar")({
  head: () => ({ meta: [{ title: "Acceso pendiente · R&M Motors" }] }),
  beforeLoad: async ({ context }) => {
    const taller = await context.queryClient.ensureQueryData(miTallerQuery);
    if (taller) throw redirect({ to: "/panel" });
  },
  component: AccesoPendiente,
});

function AccesoPendiente() {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border bg-card p-7 text-center shadow-sm">
        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
          <LockKeyhole className="size-7" />
        </div>
        <div className="mt-5 flex items-center justify-center gap-2 font-display text-lg font-bold">
          <Wrench className="size-5 text-primary" />
          R&M Motors
        </div>
        <h1 className="mt-4 text-2xl font-bold">Acceso pendiente de habilitación</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Esta cuenta todavía no tiene una sucursal de taller asignada. El alta de nuevos talleres está cerrada mientras R&M Motors se utiliza de forma privada.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Si ya trabajás en un taller registrado, pedile al administrador que te invite o que revise tus permisos. No necesitás crear otro taller.
        </p>
        <Button asChild variant="outline" className="mt-6 w-full">
          <Link to="/auth">Volver al ingreso</Link>
        </Button>
      </section>
    </main>
  );
}
