/** Catálogo inicial orientado al parque automotor argentino. Las entradas son sugerencias:
 * los campos del formulario siguen aceptando marcas y modelos que no estén en esta lista. */
export const MARCAS_VEHICULOS = [
  "Acura","Agrale","Alfa Romeo","Asia","Audi","BAIC","BMW","Changan","Chery","Chevrolet",
  "Chrysler","Citroën","Dacia","Daewoo","Daihatsu","Dodge","DS","FAW","Fiat","Ford",
  "Foton","Geely","Great Wall","Haval","Honda","Hyundai","Iveco","JAC","Jaguar","Jeep",
  "Kia","Lada","Land Rover","Lexus","Lifan","Mahindra","MAN","Maserati","Mazda","Mercedes-Benz",
  "Mini","Mitsubishi","Nissan","Peugeot","Porsche","RAM","Renault","Rover","Saab","Seat",
  "Shineray","Smart","SsangYong","Subaru","Suzuki","Tata","Tesla","Toyota","Volkswagen","Volvo",
  "Zanella"
] as const;

const MODELOS: Record<string, string[]> = {
  "acura":["Integra","MDX","RDX","TL","TSX"],
  "alfa romeo":["147","156","159","Giulia","Giulietta","MiTo","Stelvio"],
  "audi":["A1","A3","A4","A5","A6","Q2","Q3","Q5","Q7","TT"],
  "baic":["D20","X25","X35","X55","BJ40"],
  "bmw":["Serie 1","Serie 2","Serie 3","Serie 4","Serie 5","X1","X3","X5","X6"],
  "changan":["CS15","CS35","CS55","Alsvin","Hunter"],
  "chery":["QQ","Face","Fulwin","Tiggo 2","Tiggo 3","Tiggo 4","Tiggo 5","Tiggo 7","Tiggo 8"],
  "chevrolet":["Agile","Astra","Aveo","Blazer","Celta","Classic","Cobalt","Corsa","Cruze","Equinox","Meriva","Montana","Onix","Prisma","S10","Spin","Tracker","Trailblazer","Vectra","Zafira"],
  "chrysler":["Caravan","PT Cruiser","300C","Neon"],
  "citroën":["Berlingo","C3","C3 Aircross","C4","C4 Cactus","C4 Lounge","C5","Jumper","Jumpy","Xsara"],
  "daewoo":["Espero","Lanos","Leganza","Matiz","Nubira","Tico"],
  "daihatsu":["Charade","Cuore","Feroza","Terios"],
  "dodge":["Attitude","Journey","Ram","Neon"],
  "ds":["DS3","DS4","DS7"],
  "fiat":["147","500","Argo","Bravo","Cronos","Doblò","Ducato","Fiorino","Grand Siena","Idea","Mobi","Palio","Panda","Punto","Qubo","Siena","Strada","Toro","Uno"],
  "ford":["Bronco","EcoSport","Edge","Escort","Everest","F-100","F-150","Fiesta","Focus","Ka","Kuga","Maverick","Mondeo","Ranger","Territory"],
  "foton":["Aumark","Tunland","View"],
  "geely":["Emgrand","LC","X7"],
  "great wall":["Haval H1","Haval H2","Haval H6","Wingle 5","Wingle 6"],
  "haval":["H1","H2","H6","Jolion"],
  "honda":["Accord","City","Civic","CR-V","Fit","HR-V","WR-V"],
  "hyundai":["Accent","Atos","Creta","Elantra","Genesis","Grand i10","HB20","Santa Fe","Tucson","Veloster"],
  "iveco":["Daily","Eurocargo","Stralis","Tector"],
  "jac":["S2","S3","S5","T6","X200"],
  "jeep":["Cherokee","Compass","Grand Cherokee","Renegade","Wrangler"],
  "kia":["Carnival","Cerato","K2500","Picanto","Rio","Sorento","Soul","Sportage"],
  "lada":["Niva","Samara"],
  "land rover":["Defender","Discovery","Freelander","Range Rover","Range Rover Evoque"],
  "lexus":["CT","ES","IS","NX","RX"],
  "lifan":["320","Foison","X50","X60"],
  "mahindra":["Pick Up","Scorpio","Thar"],
  "mazda":["2","3","323","626","BT-50","CX-3","CX-5","MX-5"],
  "mercedes-benz":["Clase A","Clase B","Clase C","Clase E","Clase G","GLA","GLC","GLE","Sprinter","Vito"],
  "mini":["Cooper","Countryman","Clubman"],
  "mitsubishi":["ASX","L200","Lancer","Montero","Outlander","Pajero"],
  "nissan":["Frontier","Kicks","March","Pathfinder","Sentra","Tiida","Versa","X-Trail"],
  "peugeot":["106","205","206","207","208","306","307","308","405","406","408","2008","3008","5008","Partner","Expert","Boxer"],
  "porsche":["911","718","Cayenne","Macan","Panamera"],
  "ram":["1500","2500","Rampage"],
  "renault":["19","Clio","Duster","Fluence","Kangoo","Kwid","Logan","Master","Megane","Oroch","Sandero","Symbol","Stepway","Trafic"],
  "seat":["Cordoba","Ibiza","Leon","Toledo"],
  "subaru":["Forester","Impreza","Legacy","Outback","XV"],
  "suzuki":["Fun","Grand Vitara","Swift","Vitara"],
  "toyota":["4Runner","86","Agya","Camry","Corolla","Etios","Hilux","Innova","Land Cruiser","Prius","RAV4","SW4","Yaris"],
  "volkswagen":["Amarok","Bora","CrossFox","Fox","Gol","Golf","Nivus","Passat","Polo","Saveiro","Scirocco","Suran","T-Cross","Taos","Tiguan","Touareg","Up!","Vento","Virtus"],
  "volvo":["C30","C40","S40","S60","S80","V40","XC40","XC60","XC90"],
};
function normalizarClave(valor: string): string {
  return valor.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLocaleLowerCase("es").replace(/[^a-z0-9]/g, "");
}

const MODELOS_NORMALIZADOS = new Map(
  Object.entries(MODELOS).map(([marca, modelos]) => [normalizarClave(marca), modelos]),
);

export function modelosDeMarca(marca: string): string[] {
  return MODELOS_NORMALIZADOS.get(normalizarClave(marca)) ?? [];
}
