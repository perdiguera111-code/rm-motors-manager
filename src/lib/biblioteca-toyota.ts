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
