import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Idioma = "es" | "en" | "pt";
export type Tema = "rojo" | "azul" | "verde" | "violeta" | "ambar" | "celeste" | "turquesa" | "rosa" | "gris";
export type ModoColor = "claro" | "oscuro" | "sistema";
type Preferencias = { idioma: Idioma; tema: Tema; modoColor: ModoColor; setIdioma: (v: Idioma) => void; setTema: (v: Tema) => void; setModoColor: (v: ModoColor) => void; traducir: (texto: string) => string };
const Contexto = createContext<Preferencias | null>(null);
const IDIOMA_KEY = "rm-motors-idioma";
const TEMA_KEY = "rm-motors-tema";
const MODO_COLOR_KEY = "rm-motors-modo-color";

const traducciones: Record<Idioma, Record<string, string>> = {
 es: {},
 en: {
  "Inicio":"Home","Órdenes de Trabajo":"Work Orders","Órdenes":"Orders","Presupuestos":"Quotes","Gestión de códigos QR":"QR Code Management","Códigos QR":"QR Codes","Garantías y Evidencias":"Warranties & Evidence","Garantías":"Warranties","R&M AI":"R&M AI","Biblioteca técnica Toyota":"Toyota Technical Library","Biblioteca":"Library","Clientes y vehículos":"Customers & Vehicles","Clientes":"Customers","Turnos":"Appointments","Caja":"Cash Desk","Stock":"Inventory","Configuración del Taller":"Workshop Settings","Ajustes":"Settings","Mi plan y pagos":"Plan & Billing","Mi plan":"My Plan","Cerrar sesión":"Sign out","Colapsar":"Collapse","Más secciones":"More sections","Guía":"Guide","Bienvenido a":"Welcome to","¡Hola!":"Hello!","Todavía no hay órdenes de trabajo":"There are no work orders yet","Crear primera orden":"Create first work order","Nueva orden":"New work order","Ingresos, seguimiento individual, fechas estimadas y entrega.":"Vehicle intake, individual progress, estimated dates and delivery.","Ingresar":"Sign in","Crear cuenta":"Create account","Email":"Email","Contraseña":"Password","Continuar con Google":"Continue with Google","¿Olvidaste tu contraseña o correo?":"Forgot your password or email?","Bienvenido a R&M Motors":"Welcome to R&M Motors","Recuperar acceso":"Recover access","Configuración":"Settings","Datos del taller":"Workshop details","Apariencia y color":"Appearance & color","Elegí el color principal de los botones, indicadores y detalles del panel.":"Choose the main color for buttons, indicators and panel accents.","Idioma":"Language","La selección se guarda en este dispositivo y podés cambiarla cuando quieras.":"Your selection is saved on this device and can be changed at any time.","Seguridad y recuperación de cuenta":"Account security and recovery","Nombre del taller":"Workshop name","Teléfono público del taller":"Workshop phone","Dirección":"Address","Guardar datos del taller":"Save workshop details",
  "Te damos la bienvenida":"Welcome",
  "Esta es tu plataforma de gestión. Desde el menú podés recorrer las herramientas del taller. La guía es breve y podés volver a abrirla cuando quieras desde el botón «Guía».":"This is your workshop management platform. Use the menu to explore its tools. This guide is brief, and you can reopen it anytime using the “Guide” button.",
  "Primero configurá los datos de tu taller y después cargá clientes y vehículos para empezar a trabajar.":"First, configure your workshop details, then add customers and vehicles to get started.",
  "Órdenes de trabajo":"Work Orders",
  "Registrá cada ingreso al taller, el vehículo, el motivo de visita, los trabajos a realizar, los repuestos y el avance de la reparación.":"Record each vehicle intake, reason for the visit, required work, spare parts and repair progress.",
  "Mantené los estados actualizados para que el equipo sepa qué está pendiente, en reparación o listo para entregar.":"Keep statuses up to date so the team knows what is pending, being repaired or ready for pickup.",
  "Clientes y vehículos":"Customers & Vehicles",
  "Creá la ficha de cada cliente y asociá sus vehículos. La patente ayuda a identificar el vehículo y consultar su historial dentro del taller.":"Create a customer profile and link their vehicles. The license plate helps identify each vehicle and view its workshop history.",
  "Revisá los datos antes de guardar para evitar duplicados y errores en el historial.":"Check details before saving to avoid duplicates and history errors.",
  "Garantías y evidencias":"Warranties & Evidence",
  "Consultá certificados, trabajos cubiertos, fotografías y solicitudes que llegan desde el QR. Guardá evidencia clara de lo que se hizo en cada reparación.":"Review certificates, covered work, photos and requests submitted through QR codes. Keep clear evidence of each repair.",
  "La evaluación de cada reclamo la hacés vos: decidís si se acepta o se rechaza y registrás el motivo. La IA no interviene en garantías.":"You assess each claim: accept or reject it and record the reason. AI does not make warranty decisions.",
  "Es un espacio independiente de asistencia para diagnóstico mecánico, interpretación de códigos de falla y ayuda para redactar presupuestos.":"An independent assistant for mechanical diagnosis, fault-code interpretation and help drafting quotes.",
  "La IA es una herramienta de apoyo: verificá sus sugerencias con mediciones y documentación técnica. No reemplaza tu criterio.":"AI is a support tool: verify its suggestions with measurements and technical documentation. It does not replace your judgment.",
  "Turnos y agenda":"Appointments & Calendar",
  "Organizá las próximas visitas, asigná horarios y evitá superponer trabajos para el mismo vehículo o mecánico.":"Organize upcoming visits, assign times and avoid overlapping work for the same vehicle or mechanic.",
  "Confirmá los turnos con el cliente y actualizá su estado si necesita reprogramar o cancelar.":"Confirm appointments with customers and update their status if they need to reschedule or cancel.",
  "Caja y stock":"Cash Desk & Inventory",
  "En Caja registrá cobros, pagos parciales y egresos. En Stock controlá repuestos, entradas, salidas y niveles de reposición.":"Record payments, partial payments and expenses in Cash Desk. Track spare parts, stock movements and reorder levels in Inventory.",
  "Cargá los movimientos en el momento para que los saldos y existencias sean confiables.":"Record transactions as they happen so balances and stock levels stay accurate.",
  "Configuración y plan":"Settings & Plan",
  "En Configuración administrás los datos y el equipo del taller. El dueño también puede consultar el plan y los pagos.":"Manage workshop details and team settings. The owner can also review the plan and payments.",
  "Todos los talleres tienen el mismo conjunto de funciones: se puede elegir pago mensual o licencia de por vida.":"All workshops have the same features, with a choice of monthly payment or a lifetime license.",
  "Primeros pasos":"Getting started",
  "Módulo":"Module",
  "Bienvenida":"Welcome",
  "Omitir guía":"Skip guide",
  "Atrás":"Back",
  "Siguiente":"Next",
  "Finalizar":"Finish",
  "Guardando…":"Saving…",
  "Esta guía aparece una sola vez por usuario y taller. Podés volver a verla desde «Guía».":"This guide appears once per user and workshop. You can reopen it from “Guide”.",
  "Abrir guía de uso":"Open user guide",
  "Consultá tu suscripción y pagos":"View your subscription and payments",
  "Asistente técnico y administrativo":"Technical and administrative assistant",
  "Certificados, fotos y evaluación humana":"Certificates, photos and human review",
  "Manuales Toyota por modelo, motor y chasis":"Toyota manuals by model, engine and chassis",
  "Ingresos, reparaciones, seguimiento y entrega":"Vehicle intake, repairs, tracking and delivery",
  "Cotizaciones, IVA, descuentos y aprobación":"Quotes, VAT, discounts and approval",
  "Generar, imprimir, importar y asignar QR":"Generate, print, import and assign QR codes",
  "Fichas de clientes, vehículos e historial":"Customer, vehicle and history records",
  "Datos del taller, cuenta, idioma y colores":"Workshop, account, language and color settings",
  "Agenda y organización de visitas":"Appointment scheduling and visit planning",
  "Ingresos, egresos y movimientos":"Income, expenses and transactions",
  "Repuestos y control de existencias":"Spare parts and inventory control",
  "Administración del taller":"Workshop administration",
  "Más":"More",
  "Mecánico":"Mechanic",
  "Dueño":"Owner",
  "Cambiar contraseña":"Change password",
  "Nueva contraseña":"New password",
  "Confirmar contraseña":"Confirm password",
  "Actualizar contraseña":"Update password",
  "Administrá los datos del taller, tu cuenta y la apariencia de R&M Motors.":"Manage your workshop details, account and R&M Motors appearance.",
  "Tu usuario puede consultar esta información, pero sólo el dueño puede editarla.":"Your user can view this information, but only the owner can edit it.",
  "Logo del taller":"Workshop logo",
  "PNG, JPG o WebP. Hasta 5 MB.":"PNG, JPG or WebP. Up to 5 MB.",
  "Cuenta de Google":"Google account",
  "Google está vinculado a esta cuenta.":"Google is linked to this account.",
  "Vinculá tu cuenta de Google para poder ingresar con Gmail.":"Link your Google account to sign in with Gmail.",
  "Google vinculado":"Google linked",
  "Vincular Google":"Link Google",
  "La vinculación requiere que el proveedor Google esté habilitado en Supabase Auth.":"Google linking requires the provider to be enabled in Supabase Auth.",
  "Si recuperaste el acceso con Google o SMS, podés establecer una contraseña nueva desde acá.":"If you recovered access with Google or SMS, you can set a new password here.",
  "Mínimo 8 caracteres":"At least 8 characters",
  "Repetí la contraseña":"Enter the password again",
  "Teléfono verificado para recuperar el acceso":"Verified phone for account recovery",
  "Al verificar un número, podrás recibir un código SMS para volver a ingresar si olvidás tu correo o contraseña. Debe estar habilitado el proveedor SMS en Supabase.":"Verify a phone number to receive an SMS code if you forget your email or password. The SMS provider must be enabled in Supabase.",
  "Enviar código":"Send code",
  "Código de 6 dígitos":"6-digit code",
  "Verificar teléfono":"Verify phone",
  "No usamos DNI como clave de búsqueda ni mostramos correos a partir de un documento. El teléfono se valida por SMS antes de permitir acceso.":"We do not use national ID as an account lookup key or reveal emails from an ID document. Phone access is verified by SMS.",
  "El idioma elegido cambia la navegación, la guía y las pantallas principales; algunas áreas aún conservan texto en español.":"Your selected language changes navigation, the guide and main screens; some areas are still in Spanish.",
  "Email de la cuenta":"Account email",
  "No disponible":"Not available",
  "Teléfono verificado":"Verified phone",
  "Podés usarlo para recuperar el acceso mediante SMS.":"You can use it to recover access by SMS.",
  "Naranja R&M":"R&M Orange","Azul":"Blue","Verde":"Green","Violeta":"Purple","Ámbar":"Amber"
 },
 pt: {
  "Inicio":"Início","Órdenes de Trabajo":"Ordens de serviço","Órdenes":"Ordens","Presupuestos":"Orçamentos","Gestión de códigos QR":"Gestão de códigos QR","Códigos QR":"Códigos QR","Garantías y Evidencias":"Garantias e evidências","Garantías":"Garantias","R&M AI":"R&M AI","Biblioteca técnica Toyota":"Biblioteca técnica Toyota","Biblioteca":"Biblioteca","Clientes y Autos":"Clientes e veículos","Clientes":"Clientes","Turnos":"Agendamentos","Caja":"Caixa","Stock":"Estoque","Configuración del Taller":"Configurações da oficina","Ajustes":"Ajustes","Mi plan y pagos":"Meu plano e pagamentos","Mi plan":"Meu plano","Cerrar sesión":"Sair","Colapsar":"Recolher","Más secciones":"Mais seções","Guía":"Guia","Bienvenido a":"Bem-vindo à","¡Hola!":"Olá!","Todavía no hay órdenes de trabajo":"Ainda não há ordens de serviço","Crear primera orden":"Criar primeira ordem","Nueva orden":"Nova ordem","Ingresos, seguimiento individual, fechas estimadas y entrega.":"Entrada de veículos, acompanhamento, prazos estimados e entrega.","Ingresar":"Entrar","Crear cuenta":"Criar conta","Email":"Email","Contraseña":"Senha","Continuar con Google":"Continuar com Google","¿Olvidaste tu contraseña o correo?":"Esqueceu a senha ou o email?","Bienvenido a R&M Motors":"Bem-vindo à R&M Motors","Recuperar acceso":"Recuperar acesso","Configuración":"Configurações","Datos del taller":"Dados da oficina","Apariencia y color":"Aparência e cor","Elegí el color principal de los botones, indicadores y detalles del panel.":"Escolha a cor principal dos botões, indicadores e detalhes do painel.","Idioma":"Idioma","La selección se guarda en este dispositivo y podés cambiarla cuando quieras.":"Sua seleção fica salva neste dispositivo e pode ser alterada a qualquer momento.","Seguridad y recuperación de cuenta":"Segurança e recuperação da conta","Nombre del taller":"Nome da oficina","Teléfono público del taller":"Telefone da oficina","Dirección":"Endereço","Guardar datos del taller":"Salvar dados da oficina",
  "Te damos la bienvenida":"Boas-vindas",
  "Esta es tu plataforma de gestión. Desde el menú podés recorrer las herramientas del taller. La guía es breve y podés volver a abrirla cuando quieras desde el botón «Guía».":"Esta é a plataforma de gestão da sua oficina. Use o menu para explorar as ferramentas. O guia é breve e pode ser aberto novamente pelo botão “Guia”.",
  "Primero configurá los datos de tu taller y después cargá clientes y vehículos para empezar a trabajar.":"Primeiro configure os dados da oficina e depois cadastre clientes e veículos para começar.",
  "Órdenes de trabajo":"Ordens de serviço",
  "Registrá cada ingreso al taller, el vehículo, el motivo de visita, los trabajos a realizar, los repuestos y el avance de la reparación.":"Registre cada entrada de veículo, o motivo da visita, os serviços, as peças e o andamento do reparo.",
  "Mantené los estados actualizados para que el equipo sepa qué está pendiente, en reparación o listo para entregar.":"Mantenha os status atualizados para que a equipe saiba o que está pendente, em reparo ou pronto para retirada.",
  "Clientes y vehículos":"Clientes e veículos",
  "Creá la ficha de cada cliente y asociá sus vehículos. La patente ayuda a identificar el vehículo y consultar su historial dentro del taller.":"Crie o cadastro de cada cliente e associe seus veículos. A placa ajuda a identificar o veículo e consultar seu histórico na oficina.",
  "Revisá los datos antes de guardar para evitar duplicados y errores en el historial.":"Confira os dados antes de salvar para evitar duplicidades e erros no histórico.",
  "Garantías y evidencias":"Garantias e evidências",
  "Consultá certificados, trabajos cubiertos, fotografías y solicitudes que llegan desde el QR. Guardá evidencia clara de lo que se hizo en cada reparación.":"Consulte certificados, serviços cobertos, fotos e solicitações recebidas pelo QR. Guarde evidências claras de cada reparo.",
  "La evaluación de cada reclamo la hacés vos: decidís si se acepta o se rechaza y registrás el motivo. La IA no interviene en garantías.":"Você avalia cada solicitação: aceita ou rejeita e registra o motivo. A IA não decide sobre garantias.",
  "Es un espacio independiente de asistencia para diagnóstico mecánico, interpretación de códigos de falla y ayuda para redactar presupuestos.":"Um assistente independente para diagnóstico mecânico, interpretação de códigos de falha e ajuda na elaboração de orçamentos.",
  "La IA es una herramienta de apoyo: verificá sus sugerencias con mediciones y documentación técnica. No reemplaza tu criterio.":"A IA é uma ferramenta de apoio: verifique as sugestões com medições e documentação técnica. Ela não substitui seu julgamento.",
  "Turnos y agenda":"Agendamentos e calendário",
  "Organizá las próximas visitas, asigná horarios y evitá superponer trabajos para el mismo vehículo o mecánico.":"Organize as próximas visitas, defina horários e evite sobrepor serviços para o mesmo veículo ou mecânico.",
  "Confirmá los turnos con el cliente y actualizá su estado si necesita reprogramar o cancelar.":"Confirme os agendamentos com o cliente e atualize o status se precisar remarcar ou cancelar.",
  "Caja y stock":"Caixa e estoque",
  "En Caja registrá cobros, pagos parciales y egresos. En Stock controlá repuestos, entradas, salidas y niveles de reposición.":"Na Caixa registre recebimentos, pagamentos parciais e despesas. No Estoque controle peças, entradas, saídas e níveis de reposição.",
  "Cargá los movimientos en el momento para que los saldos y existencias sean confiables.":"Registre as movimentações no momento para manter saldos e estoques confiáveis.",
  "Configuración y plan":"Configurações e plano",
  "En Configuración administrás los datos y el equipo del taller. El dueño también puede consultar el plan y los pagos.":"Em Configurações gerencie os dados e a equipe da oficina. O proprietário também pode consultar o plano e os pagamentos.",
  "Todos los talleres tienen el mismo conjunto de funciones: se puede elegir pago mensual o licencia de por vida.":"Todas as oficinas têm os mesmos recursos: é possível escolher pagamento mensal ou licença vitalícia.",
  "Primeros pasos":"Primeiros passos",
  "Módulo":"Módulo",
  "Bienvenida":"Boas-vindas",
  "Omitir guía":"Pular guia",
  "Atrás":"Voltar",
  "Siguiente":"Avançar",
  "Finalizar":"Concluir",
  "Guardando…":"Salvando…",
  "Esta guía aparece una sola vez por usuario y taller. Podés volver a verla desde «Guía».":"Este guia aparece uma vez por usuário e oficina. Você pode abri-lo novamente em “Guia”.",
  "Abrir guía de uso":"Abrir guia de uso",
  "Consultá tu suscripción y pagos":"Consulte sua assinatura e pagamentos",
  "Asistente técnico y administrativo":"Assistente técnico e administrativo",
  "Certificados, fotos y evaluación humana":"Certificados, fotos e avaliação humana",
  "Manuales Toyota por modelo, motor y chasis":"Manuais Toyota por modelo, motor e chassi",
  "Ingresos, reparaciones, seguimiento y entrega":"Entrada de veículos, reparos, acompanhamento e entrega",
  "Cotizaciones, IVA, descuentos y aprobación":"Orçamentos, impostos, descontos e aprovação",
  "Generar, imprimir, importar y asignar QR":"Gerar, imprimir, importar e atribuir QR",
  "Fichas de clientes, vehículos e historial":"Cadastros de clientes, veículos e histórico",
  "Datos del taller, cuenta, idioma y colores":"Dados da oficina, conta, idioma e cores",
  "Agenda y organización de visitas":"Agenda e organização de visitas",
  "Ingresos, egresos y movimientos":"Entradas, saídas e movimentações",
  "Repuestos y control de existencias":"Peças e controle de estoque",
  "Administración del taller":"Administração da oficina",
  "Más":"Mais",
  "Mecánico":"Mecânico",
  "Dueño":"Proprietário",
  "Cambiar contraseña":"Alterar senha",
  "Nueva contraseña":"Nova senha",
  "Confirmar contraseña":"Confirmar senha",
  "Actualizar contraseña":"Atualizar senha",
  "Administrá los datos del taller, tu cuenta y la apariencia de R&M Motors.":"Gerencie os dados da oficina, sua conta e a aparência do R&M Motors.",
  "Tu usuario puede consultar esta información, pero sólo el dueño puede editarla.":"Seu usuário pode consultar estas informações, mas somente o proprietário pode editá-las.",
  "Logo del taller":"Logo da oficina",
  "PNG, JPG o WebP. Hasta 5 MB.":"PNG, JPG ou WebP. Até 5 MB.",
  "Cuenta de Google":"Conta do Google",
  "Google está vinculado a esta cuenta.":"O Google está vinculado a esta conta.",
  "Vinculá tu cuenta de Google para poder ingresar con Gmail.":"Vincule sua conta do Google para entrar com o Gmail.",
  "Google vinculado":"Google vinculado",
  "Vincular Google":"Vincular Google",
  "La vinculación requiere que el proveedor Google esté habilitado en Supabase Auth.":"A vinculação exige que o provedor Google esteja ativado no Supabase Auth.",
  "Si recuperaste el acceso con Google o SMS, podés establecer una contraseña nueva desde acá.":"Se você recuperou o acesso com Google ou SMS, pode definir uma nova senha aqui.",
  "Mínimo 8 caracteres":"Mínimo de 8 caracteres",
  "Repetí la contraseña":"Digite a senha novamente",
  "Teléfono verificado para recuperar el acceso":"Telefone verificado para recuperar o acesso",
  "Al verificar un número, podrás recibir un código SMS para volver a ingresar si olvidás tu correo o contraseña. Debe estar habilitado el proveedor SMS en Supabase.":"Ao verificar um número, você poderá receber um código SMS se esquecer seu email ou senha. O provedor SMS deve estar ativado no Supabase.",
  "Enviar código":"Enviar código",
  "Código de 6 dígitos":"Código de 6 dígitos",
  "Verificar teléfono":"Verificar telefone",
  "No usamos DNI como clave de búsqueda ni mostramos correos a partir de un documento. El teléfono se valida por SMS antes de permitir acceso.":"Não usamos documento de identidade como chave de busca nem revelamos emails a partir de um documento. O telefone é validado por SMS antes de permitir acesso.",
  "El idioma elegido cambia la navegación, la guía y las pantallas principales; algunas áreas aún conservan texto en español.":"O idioma escolhido altera a navegação, o guia e as telas principais; algumas áreas ainda permanecem em espanhol.",
  "Email de la cuenta":"Email da conta",
  "No disponible":"Indisponível",
  "Teléfono verificado":"Telefone verificado",
  "Podés usarlo para recuperar el acceso mediante SMS.":"Você pode usá-lo para recuperar o acesso por SMS.",
  "Naranja R&M":"Laranja R&M","Azul":"Azul","Verde":"Verde","Violeta":"Violeta","Ámbar":"Âmbar"
 }
};
const colores: Record<Tema, {primary:string; accent:string; sidebar:string; foreground:string}> = {
 rojo:{primary:"oklch(0.57 0.22 27)",accent:"oklch(0.95 0.045 27)",sidebar:"oklch(0.57 0.22 27)",foreground:"oklch(0.99 0 0)"},
 azul:{primary:"oklch(0.55 0.19 255)",accent:"oklch(0.94 0.035 255)",sidebar:"oklch(0.58 0.18 255)",foreground:"oklch(0.99 0 0)"},
 verde:{primary:"oklch(0.55 0.16 155)",accent:"oklch(0.94 0.035 155)",sidebar:"oklch(0.58 0.16 155)",foreground:"oklch(0.18 0.02 255)"},
 violeta:{primary:"oklch(0.56 0.2 300)",accent:"oklch(0.94 0.035 300)",sidebar:"oklch(0.58 0.2 300)",foreground:"oklch(0.99 0 0)"},
 ambar:{primary:"oklch(0.66 0.17 75)",accent:"oklch(0.95 0.045 75)",sidebar:"oklch(0.66 0.17 75)",foreground:"oklch(0.18 0.02 255)"},
 celeste:{primary:"oklch(0.62 0.14 230)",accent:"oklch(0.94 0.035 230)",sidebar:"oklch(0.62 0.14 230)",foreground:"oklch(0.18 0.02 255)"},
 turquesa:{primary:"oklch(0.62 0.13 185)",accent:"oklch(0.94 0.035 185)",sidebar:"oklch(0.62 0.13 185)",foreground:"oklch(0.18 0.02 255)"},
 rosa:{primary:"oklch(0.62 0.19 5)",accent:"oklch(0.95 0.035 5)",sidebar:"oklch(0.62 0.19 5)",foreground:"oklch(0.18 0.02 255)"},
 gris:{primary:"oklch(0.48 0.025 255)",accent:"oklch(0.94 0.008 255)",sidebar:"oklch(0.48 0.025 255)",foreground:"oklch(0.99 0 0)"}
};

export function PreferenciasProvider({children}:{children:ReactNode}) {
 const [idioma,setIdioma] = useState<Idioma>("es");
 const [tema,setTema] = useState<Tema>("rojo");
 const [modoColor,setModoColor] = useState<ModoColor>("claro");
 useEffect(()=>{
  const i=localStorage.getItem(IDIOMA_KEY); if(i==="es"||i==="en"||i==="pt")setIdioma(i);
  const t=localStorage.getItem(TEMA_KEY); if(t==="rojo"||t==="azul"||t==="verde"||t==="violeta"||t==="ambar"||t==="celeste"||t==="turquesa"||t==="rosa"||t==="gris")setTema(t);
  const m=localStorage.getItem(MODO_COLOR_KEY); if(m==="claro"||m==="oscuro"||m==="sistema")setModoColor(m);
 },[]);
 useEffect(()=>{
  document.documentElement.lang=idioma==="es"?"es-AR":idioma==="pt"?"pt-BR":"en";
  localStorage.setItem(IDIOMA_KEY,idioma);
 },[idioma]);
 useEffect(()=>{
  const root=document.documentElement;const c=colores[tema];
  root.style.setProperty("--primary",c.primary);root.style.setProperty("--primary-foreground",c.foreground);root.style.setProperty("--ring",c.primary);root.style.setProperty("--sidebar-primary",c.sidebar);root.style.setProperty("--accent",c.accent);root.style.setProperty("--accent-foreground",c.primary);
  localStorage.setItem(TEMA_KEY,tema);
 },[tema]);
 useEffect(()=>{
  const root=document.documentElement;
  const aplicar=()=>root.classList.toggle("dark",modoColor==="oscuro"||(modoColor==="sistema"&&window.matchMedia("(prefers-color-scheme: dark)").matches));
  aplicar();
  localStorage.setItem(MODO_COLOR_KEY,modoColor);
  if(modoColor!=="sistema")return;
  const media=window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change",aplicar);
  return ()=>media.removeEventListener("change",aplicar);
 },[modoColor]);
 const value=useMemo(()=>({idioma,tema,modoColor,setIdioma,setTema,setModoColor,traducir:(texto:string)=>traducciones[idioma][texto]??texto}),[idioma,tema,modoColor]);
 return <Contexto.Provider value={value}>{children}</Contexto.Provider>;
}
export function usePreferencias(){const value=useContext(Contexto);if(!value)throw new Error("usePreferencias debe usarse dentro de PreferenciasProvider");return value;}
