export type DocumentoToyota = {
  id: string;
  modelo: string;
  referencia: string;
  titulo: string;
  idioma: "Español" | "Inglés" | "Portugués";
  regiones: string[];
  motores: string[];
  codigosModelo: string[];
  anios?: [number, number];
  url: string;
  descripcion: string;
};

const DOCS: DocumentoToyota[] = [
  { id:"hilux-1kd", modelo:"Hilux", referencia:"N00076", titulo:"Manual de reparación Hilux – motor 1KD-FTV", idioma:"Español", regiones:["Argentina","Sudamérica"], motores:["1KD-FTV"], codigosModelo:["KUN26","KUN25"], anios:[2005,2015], url:"https://www.toyota.com.ar/", descripcion:"Referencia técnica de motor y sistemas asociados." },
  { id:"hilux-1gd", modelo:"Hilux", referencia:"RM21K6E", titulo:"Manual de reparación Hilux – motor 1GD-FTV", idioma:"Inglés", regiones:["Sudamérica"], motores:["1GD-FTV"], codigosModelo:["GUN126","GUN125"], anios:[2016,2026], url:"https://www.toyota-global.com/", descripcion:"Documentación de referencia para la generación con motor GD." },
  { id:"hilux-2gd", modelo:"Hilux", referencia:"RM21K6E", titulo:"Manual de reparación Hilux – motor 2GD-FTV", idioma:"Inglés", regiones:["Sudamérica"], motores:["2GD-FTV"], codigosModelo:["GUN123","GUN125"], anios:[2016,2026], url:"https://www.toyota-global.com/", descripcion:"Referencia de motor 2GD." },
  { id:"corolla-2zr", modelo:"Corolla", referencia:"RM12A0E", titulo:"Manual de reparación Corolla – 2ZR-FE", idioma:"Inglés", regiones:["Sudamérica","Global"], motores:["2ZR-FE"], codigosModelo:["ZRE142","ZRE172"], anios:[2008,2019], url:"https://www.toyota-global.com/", descripcion:"Referencia de motor y sistemas del Corolla." },
  { id:"corolla-1zz", modelo:"Corolla", referencia:"RM821E", titulo:"Manual de reparación Corolla – 1ZZ-FE", idioma:"Inglés", regiones:["Global"], motores:["1ZZ-FE"], codigosModelo:["ZZE"], anios:[2000,2008], url:"https://www.toyota-global.com/", descripcion:"Referencia técnica para motor 1ZZ-FE." },
  { id:"etios-2nr", modelo:"Etios", referencia:"RM20A0E", titulo:"Manual de reparación Etios – 2NR-FE", idioma:"Inglés", regiones:["Argentina","Sudamérica"], motores:["2NR-FE"], codigosModelo:["NGK"], anios:[2013,2023], url:"https://www.toyota.com.ar/", descripcion:"Referencia de motor y sistemas." },
  { id:"yaris-2nr", modelo:"Yaris", referencia:"RM20A0E", titulo:"Manual de reparación Yaris – 2NR-FE", idioma:"Inglés", regiones:["Sudamérica","Global"], motores:["2NR-FE"], codigosModelo:["NSP"], anios:[2016,2026], url:"https://www.toyota-global.com/", descripcion:"Referencia técnica de motor." },
  { id:"rav4-2az", modelo:"RAV4", referencia:"RM103E", titulo:"Manual de reparación RAV4 – 2AZ-FE", idioma:"Inglés", regiones:["Global"], motores:["2AZ-FE"], codigosModelo:["ACA"], anios:[2005,2012], url:"https://www.toyota-global.com/", descripcion:"Referencia de motor y tren motriz." },
  { id:"rav4-2ar", modelo:"RAV4", referencia:"RM25A0E", titulo:"Manual de reparación RAV4 – 2AR-FE", idioma:"Inglés", regiones:["Global"], motores:["2AR-FE"], codigosModelo:["ASA"], anios:[2013,2018], url:"https://www.toyota-global.com/", descripcion:"Referencia técnica de motor." },
  { id:"landcruiser-1vd", modelo:"Land Cruiser", referencia:"RM23A0E", titulo:"Manual de reparación Land Cruiser – 1VD-FTV", idioma:"Inglés", regiones:["Global"], motores:["1VD-FTV"], codigosModelo:["VDJ"], anios:[2007,2021], url:"https://www.toyota-global.com/", descripcion:"Referencia de motor diésel V8." },
  { id:"hilux-5l", modelo:"Hilux", referencia:"RM578E", titulo:"Manual de reparación Hilux – 5L", idioma:"Inglés", regiones:["Sudamérica","Global"], motores:["5L","3L"], codigosModelo:["LN"], anios:[1997,2005], url:"https://www.toyota-global.com/", descripcion:"Referencia de motores diésel serie L." },
  { id:"sw4-1kd", modelo:"SW4", referencia:"N00076", titulo:"Manual de reparación SW4 – 1KD-FTV", idioma:"Español", regiones:["Argentina","Sudamérica"], motores:["1KD-FTV"], codigosModelo:["KUN"], anios:[2005,2015], url:"https://www.toyota.com.ar/", descripcion:"Referencia de motor y sistemas." },
  { id:"corolla-2zz", modelo:"Corolla", referencia:"RM785E", titulo:"Manual de reparación Corolla – 2ZZ-GE", idioma:"Inglés", regiones:["Global"], motores:["2ZZ-GE"], codigosModelo:["ZZE"], anios:[2002,2006], url:"https://www.toyota-global.com/", descripcion:"Referencia de motor de alto rendimiento." },
];

function normalizar(valor: string) {
  return valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").replace(/[^a-z0-9]/g, "");
}

export const DOCUMENTOS_TOYOTA = DOCS;

export function buscarDocumentosToyota(consulta: string, idioma = "Todos", region?: string) {
  const q = normalizar(consulta);
  return DOCS.filter((doc) => {
    const texto = normalizar([doc.modelo, doc.referencia, doc.titulo, doc.descripcion, ...doc.motores, ...doc.codigosModelo].join(" "));
    return (!q || texto.includes(q)) &&
      (idioma === "Todos" || doc.idioma === idioma) &&
      (!region || region === "Todas" || doc.regiones.includes(region));
  });
}

export function buscarDocumentosToyotaCompatibles(input: { modelo?: string; anio?: number; motor?: string; codigoModelo?: string }) {
  const motor = normalizar(input.motor ?? "");
  const codigo = normalizar(input.codigoModelo ?? "");
  const modelo = normalizar(input.modelo ?? "");
  if (!motor && !codigo && !modelo) return [];
  return DOCS.map((doc) => {
    const motivos: string[] = [];
    const motorMatch = Boolean(motor && doc.motores.some((m) => normalizar(m) === motor));
    const codigoMatch = Boolean(codigo && doc.codigosModelo.some((m) => normalizar(m) === codigo));
    const modeloMatch = Boolean(modelo && normalizar(doc.modelo) === modelo);
    const anioMatch = Boolean(input.anio && doc.anios && input.anio >= doc.anios[0] && input.anio <= doc.anios[1]);
    if (motorMatch) motivos.push("Coincidencia exacta de motor");
    if (codigoMatch) motivos.push("Coincidencia exacta de código de chasis/modelo");
    if (modeloMatch) motivos.push("Coincidencia de modelo");
    if (anioMatch) motivos.push("Año dentro del rango de referencia");
    const score = (motorMatch ? 8 : 0) + (codigoMatch ? 8 : 0) + (modeloMatch ? 2 : 0) + (anioMatch ? 1 : 0);
    return { ...doc, nivel: score >= 8 ? "fuerte" as const : score > 0 ? "posible" as const : "sin_coincidencia" as const, motivos, score };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score);
}
