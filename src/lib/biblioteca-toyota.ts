export type DocumentoToyota = {
  id: string;
  modelo: string;
  codigos: string[];
  motores: string[];
  periodo: string;
  regiones: string[];
  idioma: string;
  referencia: string;
  formato: string;
  urlCatalogo: string;
  urlDescarga?: string;
  observaciones?: string;
};

export const DOCUMENTOS_TOYOTA: DocumentoToyota[] = [
  {
    id: "hilux-2008-es",
    modelo: "Hilux",
    codigos: ["TGN26", "TGN36", "GGN25", "KUN25", "KUN26", "KUN35", "KUN36"],
    motores: ["2TR-FE", "1KD-FTV", "2KD-FTV", "1GR-FE"],
    periodo: "Desde 10/2008 (fin no indicado en el índice)",
    regiones: ["No especificada en la ficha"],
    idioma: "Español",
    referencia: "HiluxOct2008",
    formato: "CD",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/hiluxoct2008/-/archive/main/hiluxoct2008-main.zip",
    observaciones: "La ficha del catálogo no indica fecha final ni mercado específico. Confirmar compatibilidad por código de modelo.",
  },
  {
    id: "hilux-2010-es",
    modelo: "Hilux",
    codigos: ["TGN26", "TGN36", "GGN25", "KUN25", "KUN26", "KUN35", "KUN36"],
    motores: ["2TR-FE", "1KD-FTV", "2KD-FTV", "1GR-FE"],
    periodo: "Desde 10/2010 (fin no indicado en el índice)",
    regiones: ["No especificada en la ficha"],
    idioma: "Español",
    referencia: "HiluxOct2010V2",
    formato: "CD",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/hiluxoct2010v2/-/archive/main/hiluxoct2010v2-main.zip",
    observaciones: "La ficha del catálogo no indica fecha final ni mercado específico. Confirmar compatibilidad por código de modelo.",
  },
  {
    id: "hilux-2016-sudamerica",
    modelo: "Hilux",
    codigos: ["GUN125", "GUN126", "GUN135", "KUN122", "KUN125", "KUN126", "KUN135", "KUN136", "TGN121", "TGN126", "TGN136"],
    motores: ["1GD-FTV", "2GD-FTV", "1KD-FTV", "2KD-FTV", "2TR-FE", "2TR-FBE"],
    periodo: "Desde 10/2016 (fin no indicado en el índice)",
    regiones: ["Europa", "General", "Centroamérica", "Sudamérica"],
    idioma: "Inglés",
    referencia: "N00149",
    formato: "Web",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/n00149/-/archive/main/n00149-main.zip",
    observaciones: "Incluye Sudamérica en el alcance regional listado por la fuente. Verificar versión y motor exactos.",
  },
  {
    id: "fortuner-hilux-2016-sudamerica",
    modelo: "Fortuner / Hilux SR5",
    codigos: ["GGN155", "GUN156", "KUN156", "TGN156", "TGN166", "TGN168"],
    motores: ["2TR-FE", "1GD-FTV", "1KD-FTV", "1GR-FE"],
    periodo: "Desde 10/2016 (fin no indicado en el índice)",
    regiones: ["General", "Europa", "Centroamérica", "Sudamérica"],
    idioma: "Inglés",
    referencia: "N00185",
    formato: "Web",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/n00185/-/archive/main/n00185-main.zip",
    observaciones: "La ficha del índice incluye Sudamérica; no asumir que todas las configuraciones regionales son idénticas.",
  },
  {
    id: "corolla-2010-latam",
    modelo: "Corolla",
    codigos: ["NZE141", "ZZE141", "ZZE142", "ZRE141", "ZRE142", "ZRE143", "CE140"],
    motores: ["1ZZ-FE", "1ZZ-FBE", "3ZZ-FE", "1ZR-FE", "2ZR-FE", "3ZR-FBE", "1NZ-FE", "2C"],
    periodo: "Hasta 08/2010 (inicio no indicado en el índice)",
    regiones: ["General", "GCC", "Hong Kong", "Latinoamérica"],
    idioma: "Español",
    referencia: "RM0846S",
    formato: "HtmlWeb",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/rm0846s/-/archive/main/rm0846s-main.zip",
    observaciones: "La ficha indica Latinoamérica. Verificar código de modelo, motor y fecha de producción antes de aplicar procedimientos.",
  },

  {
    id: "fortuner-hilux-sr5-2011-sudamerica",
    modelo: "Fortuner / Hilux SR5",
    codigos: ["TGN51", "TGN61", "KUN51", "KUN61", "GGN50", "GGN60"],
    motores: ["2TR-FE", "2TR-FBE", "1KD-FTV", "1GR-FE"],
    periodo: "Hasta 10/2011 (inicio no indicado en el índice)",
    regiones: ["General", "Centroamérica", "Sudamérica"],
    idioma: "Inglés",
    referencia: "RM01G8EF",
    formato: "HtmlWeb",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/rm01g8ef/-/archive/main/rm01g8ef-main.zip",
    observaciones: "Ficha regional que incluye Sudamérica. Confirmar código de modelo y motorización.",
  },
  {
    id: "fortuner-hilux-sr5-2015-sudamerica",
    modelo: "Fortuner / Hilux SR5",
    codigos: ["TGN51", "TGN61", "KUN51", "KUN60", "KUN61", "GGN50", "GGN60"],
    motores: ["2TR-FE", "2TR-FBE", "1KD-FTV", "2KD-FTV", "1GR-FE"],
    periodo: "Hasta 04/2015 (inicio no indicado en el índice)",
    regiones: ["General", "Centroamérica", "Sudamérica"],
    idioma: "Inglés",
    referencia: "RM21K6E",
    formato: "HtmlWeb",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/rm21k6e/-/archive/main/rm21k6e-main.zip",
    observaciones: "Ficha regional que incluye Sudamérica. No asumir compatibilidad con versiones posteriores.",
  },
  {
    id: "corolla-2013-latam",
    modelo: "Corolla",
    codigos: ["NZE141", "ZZE141", "ZZE142", "ZRE141", "ZRE142", "ZRE143", "CE140"],
    motores: ["1NZ-FE", "1ZZ-FE", "1ZZ-FBE", "3ZZ-FE", "1ZR-FE", "2ZR-FE", "2ZR-FBE", "3ZR-FBE", "2C"],
    periodo: "Hasta 03/2013 (inicio no indicado en el índice)",
    regiones: ["General", "GCC", "Hong Kong", "Latinoamérica"],
    idioma: "Inglés",
    referencia: "RM1803E",
    formato: "HtmlWeb",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/rm1803e/-/archive/main/rm1803e-main.zip",
    observaciones: "La ficha indica Latinoamérica, pero está en inglés. Confirmar aplicación exacta.",
  },
  {
    id: "corolla-2016-argentina",
    modelo: "Corolla",
    codigos: ["ZRE171", "ZRE172", "ZRE173", "ZZE172"],
    motores: ["1ZR-FE", "1ZR-FAE", "2ZR-FE", "2ZR-FBE", "3ZR-FE", "3ZR-FBE", "1ZZ-FE"],
    periodo: "Desde 08/2016 (fin no indicado en el índice)",
    regiones: ["General", "GCC", "Australia", "Filipinas", "Brasil", "Argentina", "Venezuela"],
    idioma: "Inglés",
    referencia: "N00076",
    formato: "Web",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/n00076/-/archive/main/n00076-main.zip",
    observaciones: "La ficha del catálogo menciona explícitamente Argentina. Confirmar versión, motor y fecha de fabricación.",
  },
  {
    id: "hilux-2012-sudamerica",
    modelo: "Hilux",
    codigos: ["TGN26", "TGN36", "KUN15", "KUN25", "KUN26", "KUN35", "KUN36", "GGN25"],
    motores: ["2TR-FE", "2TR-FBE", "1KD-FTV", "2KD-FTV", "1GR-FE"],
    periodo: "Hasta 10/2012 (inicio no indicado en el índice)",
    regiones: ["General", "Centroamérica", "Sudamérica", "ANCOM"],
    idioma: "Inglés",
    referencia: "RM1843E",
    formato: "HtmlWeb",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/rm1843e/-/archive/main/rm1843e-main.zip",
    observaciones: "Ficha regional que incluye Sudamérica. Revisar especialmente variantes de motor y mercado.",
  },
  {
    id: "hilux-2014-sudamerica",
    modelo: "Hilux",
    codigos: ["TGN26", "TGN36", "KUN15", "KUN25", "KUN26", "KUN35", "KUN36", "GGN25"],
    motores: ["2TR-FE", "2TR-FBE", "1KD-FTV", "2KD-FTV", "1GR-FE"],
    periodo: "Hasta 10/2014 (inicio no indicado en el índice)",
    regiones: ["General", "Centroamérica", "Sudamérica", "ANCOM"],
    idioma: "Inglés",
    referencia: "N00049",
    formato: "Web",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/n00049/-/archive/main/n00049-main.zip",
    observaciones: "Ficha regional que incluye Sudamérica. Verificar fecha de producción y código completo.",
  },
  {
    id: "hiace-2014-2019",
    modelo: "Hiace",
    codigos: ["TRH20", "TRH21", "TRH22", "KDH20", "KDH21", "KDH22", "LH20", "LH21", "LH22", "GDH20"],
    motores: ["1TR-FE", "2TR-FE", "1KD-FTV", "2KD-FTV", "5L-E", "1GT-FTV"],
    periodo: "Desde 10/2014 hasta 02/2019",
    regiones: ["General", "GCC", "Australia", "Rusia", "Sudáfrica", "Malasia", "Tailandia"],
    idioma: "Inglés",
    referencia: "RM26T6E",
    formato: "XmlWeb",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/rm26t6e/-/archive/main/rm26t6e-main.zip",
    observaciones: "La ficha no lista Sudamérica. Se conserva como referencia técnica posible, no como aplicación regional confirmada.",
  },
  {
    id: "hiace-2019",
    modelo: "Hiace",
    codigos: ["GDH30", "GDH32", "GRH30", "GRH32"],
    motores: ["1GD-FTV", "7GR-FKS"],
    periodo: "Desde 02/2019 hasta 01/2022",
    regiones: ["General", "GCC", "Australia"],
    idioma: "Inglés",
    referencia: "N00349",
    formato: "Web",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/n00349/-/archive/main/n00349-main.zip",
    observaciones: "La ficha no lista Sudamérica. No tratar como manual confirmado para una unidad argentina sin validar el mercado.",
  },
  {
    id: "hilux-2016-sudamerica",
    modelo: "Hilux",
    codigos: ["GUN125", "GUN126", "GUN135", "KUN122", "KUN125", "KUN126", "KUN135", "KUN136", "TGN121", "TGN126", "TGN136"],
    motores: ["1GD-FTV", "2GD-FTV", "1KD-FTV", "2KD-FTV", "2TR-FE", "2TR-FBE"],
    periodo: "Desde 10/2016 (fin no indicado en el índice)",
    regiones: ["Europa", "General", "Centroamérica", "Sudamérica"],
    idioma: "Inglés",
    referencia: "N00149",
    formato: "Web",
    urlCatalogo: "https://toyotamanuals.gitlab.io/toyotamanuals/",
    urlDescarga: "https://gitlab.com/ToyotaManuals/n00149/-/archive/main/n00149-main.zip",
    observaciones: "Incluye Sudamérica en el alcance regional listado por la fuente. Verificar versión y motor exactos.",
  },

];

export function buscarDocumentosToyota(
  consulta: string,
  idioma = "Todos",
  region = "Todas",
): DocumentoToyota[] {
  const termino = normalizar(consulta);
  return DOCUMENTOS_TOYOTA.filter((documento) => {
    const coincideTexto = !termino || normalizar([
      documento.modelo,
      documento.referencia,
      documento.periodo,
      ...documento.codigos,
      ...documento.motores,
      ...documento.regiones,
    ].join(" ")).includes(termino);
    const coincideIdioma = idioma === "Todos" || documento.idioma === idioma;
    const coincideRegion = region === "Todas" || documento.regiones.some((item) => normalizar(item) === normalizar(region));
    return coincideTexto && coincideIdioma && coincideRegion;
  });
}

function normalizar(valor: string): string {
  return valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").trim();
}

export type DatosVehiculoToyota = {
  modelo?: string | null;
  anio?: number | null;
  codigoModelo?: string | null;
  motor?: string | null;
};

export type CoincidenciaToyota = {
  documento: DocumentoToyota;
  puntaje: number;
  nivel: "fuerte" | "posible";
  motivos: string[];
};

/**
 * Devuelve candidatos para revisión del mecánico. Un modelo comercial por sí
 * solo nunca se presenta como compatibilidad confirmada.
 */
export function buscarDocumentosToyotaCompatibles(
  vehiculo: DatosVehiculoToyota,
): CoincidenciaToyota[] {
  const modelo = normalizar(vehiculo.modelo ?? "");
  const motor = normalizar(vehiculo.motor ?? "");
  const codigo = normalizar(vehiculo.codigoModelo ?? "");
  const anio = vehiculo.anio && Number.isInteger(vehiculo.anio) ? vehiculo.anio : null;
  if (!modelo && !motor && !codigo) return [];

  return DOCUMENTOS_TOYOTA.map((documento) => {
    const modeloDoc = normalizar(documento.modelo);
    const coincideModelo = Boolean(modelo && modeloDoc.split(/[ /]+/).some((parte) => modelo.includes(parte) || parte.includes(modelo)));
    const coincideMotor = Boolean(motor && documento.motores.some((item) => normalizar(item) === motor));
    const coincideCodigo = Boolean(codigo && documento.codigos.some((item) => {
      const valor = normalizar(item).replace(/[^a-z0-9]/g, "");
      const buscado = codigo.replace(/[^a-z0-9]/g, "");
      return valor === buscado || (buscado.length >= 4 && valor.includes(buscado));
    }));
    if (!coincideModelo && !coincideMotor && !coincideCodigo) return null;

    const motivos: string[] = [];
    let puntaje = 0;
    if (coincideModelo) { puntaje += 2; motivos.push("Coincide el modelo comercial"); }
    if (coincideMotor) { puntaje += 5; motivos.push("Coincide el código de motor"); }
    if (coincideCodigo) { puntaje += 6; motivos.push("Coincide el código de modelo/chasis"); }
    if (anio) {
      const anios = [...documento.periodo.matchAll(/(?:19|20)\d{2}/g)].map((m) => Number(m[0]));
      if (anios.length >= 2 && anio >= Math.min(...anios) && anio <= Math.max(...anios)) {
        puntaje += 2; motivos.push("El año cae dentro del período indicado");
      } else if (anios.length === 1 && anio === anios[0]) {
        puntaje += 2; motivos.push("Coincide el año indicado");
      }
    }
    return {
      documento,
      puntaje,
      nivel: coincideCodigo || coincideMotor ? "fuerte" as const : "posible" as const,
      motivos,
    };
  }).filter((item): item is CoincidenciaToyota => item !== null)
    .sort((a, b) => b.puntaje - a.puntaje || a.documento.modelo.localeCompare(b.documento.modelo));
}
