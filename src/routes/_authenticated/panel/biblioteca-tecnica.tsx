import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { BookOpen, ExternalLink, FileDown, Search, ShieldAlert } from "lucide-react";
import { buscarDocumentosToyota, buscarDocumentosToyotaCompatibles } from "@/lib/biblioteca-toyota";

export const Route = createFileRoute("/_authenticated/panel/biblioteca-tecnica")({
  validateSearch: (search: Record<string, unknown>) => ({
    modelo: typeof search.modelo === "string" ? search.modelo : "",
    anio: typeof search.anio === "string" ? search.anio : "",
  }),
  head: () => ({ meta: [{ title: "Biblioteca técnica Toyota · R&M Motors" }] }),
  component: BibliotecaToyota,
});

function BibliotecaToyota() {
  const search = Route.useSearch();
  const [consulta, setConsulta] = useState("");
  const [idioma, setIdioma] = useState("Todos");
  const [region, setRegion] = useState("Todas");
  const [modeloVehiculo, setModeloVehiculo] = useState(search.modelo);
  const [anioVehiculo, setAnioVehiculo] = useState(search.anio);
  const [codigoVehiculo, setCodigoVehiculo] = useState("");
  const [motorVehiculo, setMotorVehiculo] = useState("");
  const compatibles = useMemo(
    () => buscarDocumentosToyotaCompatibles({ modelo: modeloVehiculo, anio: anioVehiculo ? Number(anioVehiculo) : null, codigoModelo: codigoVehiculo, motor: motorVehiculo }),
    [modeloVehiculo, anioVehiculo, codigoVehiculo, motorVehiculo],
  );
  const documentos = useMemo(
    () => buscarDocumentosToyota(consulta, idioma, region),
    [consulta, idioma, region],
  );

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex items-center gap-2 text-primary">
          <BookOpen className="size-6" />
          <span className="text-sm font-semibold uppercase tracking-wide">Biblioteca técnica · Primera marca</span>
        </div>
        <h1 className="font-display text-2xl font-bold sm:text-3xl">Toyota</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Buscá documentación por modelo, código de chasis, motor o referencia. Revisá siempre la aplicación exacta antes de usar un procedimiento.
        </p>
      </header>

      <section className="rounded-xl border bg-card p-4">
        <div className="mb-3">
          <h2 className="font-semibold">Buscar por datos del vehículo</h2>
          <p className="mt-1 text-xs text-muted-foreground">Ingresá los datos que tengas. El sistema ordena documentos candidatos; no confirma compatibilidad si falta validar la versión y el mercado.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm"><span className="mb-1 block font-medium">Modelo</span>
            <input value={modeloVehiculo} onChange={(event) => setModeloVehiculo(event.target.value)} placeholder="Ej.: Hilux, Corolla" className="h-10 w-full rounded-lg border bg-background px-3" />
          </label>
          <label className="text-sm"><span className="mb-1 block font-medium">Año</span>
            <input type="number" min="1900" max="2100" value={anioVehiculo} onChange={(event) => setAnioVehiculo(event.target.value)} placeholder="Ej.: 2018" className="h-10 w-full rounded-lg border bg-background px-3" />
          </label>
          <label className="text-sm"><span className="mb-1 block font-medium">Código de modelo / chasis</span>
            <input value={codigoVehiculo} onChange={(event) => setCodigoVehiculo(event.target.value)} placeholder="Ej.: GUN126" className="h-10 w-full rounded-lg border bg-background px-3 uppercase" />
          </label>
          <label className="text-sm"><span className="mb-1 block font-medium">Código de motor</span>
            <input value={motorVehiculo} onChange={(event) => setMotorVehiculo(event.target.value)} placeholder="Ej.: 1GD-FTV" className="h-10 w-full rounded-lg border bg-background px-3 uppercase" />
          </label>
        </div>
        {(modeloVehiculo || codigoVehiculo || motorVehiculo) && (
          <div className="mt-4 space-y-2">
            <p className="text-sm font-medium">{compatibles.length} documentos candidatos</p>
            {compatibles.length === 0 ? (
              <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">No hay coincidencias con esos datos en la carga actual. Probá la búsqueda general o verificá el código.</p>
            ) : compatibles.slice(0, 8).map(({ documento, nivel, motivos }) => (
              <article key={documento.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{documento.modelo} · {documento.referencia}</p>
                  <span className="rounded-full bg-muted px-2 py-1 text-xs">{nivel === "fuerte" ? "Coincidencia por motor/chasis" : "Coincidencia posible"}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{motivos.join(" · ")}</p>
                <p className="mt-1 text-xs text-muted-foreground">{documento.periodo} · {documento.regiones.join(", ")}</p>
                <a href={documento.urlDescarga ?? documento.urlCatalogo} target="_blank" rel="noreferrer" className="mt-2 inline-flex text-sm font-medium text-primary underline underline-offset-4">Abrir fuente</a>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-card p-4">
        <label htmlFor="buscar-toyota" className="mb-2 block text-sm font-medium">Buscar documentación</label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input id="buscar-toyota" value={consulta} onChange={(event) => setConsulta(event.target.value)}
            placeholder="Ej.: Hilux, 1KD-FTV, KUN26, Corolla..."
            className="h-11 w-full rounded-lg border bg-background pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Idioma</span>
            <select value={idioma} onChange={(event) => setIdioma(event.target.value)}
              className="h-10 w-full rounded-lg border bg-background px-3">
              <option>Todos</option><option>Español</option><option>Inglés</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Región</span>
            <select value={region} onChange={(event) => setRegion(event.target.value)}
              className="h-10 w-full rounded-lg border bg-background px-3">
              <option>Todas</option><option>Sudamérica</option><option>Latinoamérica</option><option>General</option>
            </select>
          </label>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{documentos.length} referencias encontradas en el catálogo incorporado.</p>
      </section>

      <section className="space-y-3">
        {documentos.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center">
            <Search className="mx-auto size-8 text-muted-foreground" />
            <p className="mt-2 font-medium">No encontramos coincidencias</p>
            <p className="mt-1 text-sm text-muted-foreground">Probá con otro código de motor, chasis o modelo. También podés consultar el catálogo original.</p>
          </div>
        ) : documentos.map((documento) => (
          <article key={documento.id} className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">{documento.modelo}</h2>
                <p className="text-xs text-muted-foreground">Referencia {documento.referencia} · {documento.formato}</p>
              </div>
              <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">{documento.idioma}</span>
            </div>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-muted-foreground">Códigos de modelo / chasis</dt><dd className="mt-1">{documento.codigos.join(", ")}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Motores listados</dt><dd className="mt-1">{documento.motores.join(", ")}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Período indicado</dt><dd className="mt-1">{documento.periodo}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Regiones de la ficha</dt><dd className="mt-1">{documento.regiones.join(", ")}</dd></div>
            </dl>
            {documento.observaciones && <p className="mt-3 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">{documento.observaciones}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {documento.urlDescarga && <a href={documento.urlDescarga} target="_blank" rel="noreferrer"
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90">
                <FileDown className="size-4" /> Abrir archivo de origen
              </a>}
              <a href={documento.urlCatalogo} target="_blank" rel="noreferrer"
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted">
                <ExternalLink className="size-4" /> Ver catálogo Toyota
              </a>
            </div>
          </article>
        ))}
      </section>

      <aside className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <h2 className="font-semibold">Verificación técnica obligatoria</h2>
            <p className="text-sm text-muted-foreground">
              Esta primera carga indexa metadatos y enlaces del catálogo externo; no aloja ni modifica manuales. Los datos de mercado, motor, código de modelo y fecha de producción deben coincidir con el vehículo real. El catálogo no garantiza que cada documento sea válido para todas las versiones de Argentina.
            </p>
          </div>
        </div>
      </aside>

      <p className="text-xs text-muted-foreground">
        Fuente externa: Toyota Manuals. La disponibilidad, las condiciones de uso y los derechos sobre cada documento dependen de su titular y del sitio de origen.
      </p>
    </div>
  );
}
