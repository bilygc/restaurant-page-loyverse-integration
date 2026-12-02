/**
 * All user-facing strings (es-MX) live in ONE place (project invariant).
 * Components must not hardcode copy; import from this module instead.
 * Untrusted text (customer notes, item names, dining_option) is
 * NEVER stored here — those come from the API and are always rendered as text
 * by React.
 */
import type { KitchenState, SyncStatus } from "@restaurant/shared";
import type { CategoryId, DescriptionKey } from "./placeholders";

export const M = {
  // ---- Brand / header ----
  brandTitle: "Sugoi Sushi",
  brandSubtitle: "Sushi y rollos a domicilio",
  brandName: "Sugoi",
  brandTagline: "SUSHI",
  hoursPill: "12:00 pm – 11:30 pm",
  hoursLabel: "Horario de atención",
  accountName: "Carlos M.", // TODO(auth): static placeholder until a session exists.
  searchPlaceholder: "Buscar",
  searchAria: "Buscar en el menú",
  cartAria: "Abrir carrito",
  profileAria: "Abrir menú de cuenta",

  nav: {
    horario: "Horario",
    rollos: "Rollos Empanizados",
    entradas: "Entradas",
    bebidas: "Bebidas",
    menu: "Menú",
    promociones: "Promociones",
    nosotros: "Nosotros",
    contacto: "Contacto",
  } as const,

  // ---- Hero ----
  heroHeadline: "El antojo no tiene límites..",
  heroSubhead: "¡Y ahora nosotros tampoco!",
  heroCta: "Ordenar Ahora",
  heroImageAlt: "Rollo Sugoi empanizado con salsa de mango, aguacate y ajonjolí",
  heroAria: "Promoción del día",

  // ---- Category tabs (labels are copy; ids live in lib/placeholders.ts) ----
  categoryLabels: {
    populares: { desktop: "Populares", mobile: "Popular", emoji: "🔥" },
    rollos: { desktop: "Rollos Empanizados", mobile: "Rollos Especiales", emoji: "🍣" },
    naturales: { desktop: "Rollos Naturales", mobile: "Rollos Naturales", emoji: "🍥" },
    entradas: { desktop: "Entradas", mobile: "Entradas", emoji: "🍲" },
    bebidas: { desktop: "Bebidas", mobile: "Bebidas", emoji: "🥤" },
  } as Record<CategoryId, { desktop: string; mobile: string; emoji: string }>,
  categoryNavAria: "Categorías del menú",

  // ---- Menu ----
  menuHeading: "Menú",
  menuLoading: "Cargando menú…",
  estimateDisclaimer: "Precios del servidor. El total final lo confirma el servidor al pagar.",
  addButton: "Agregar",
  soldOutLabel: "Agotado",
  searchEmpty: "No encontramos platillos con ese nombre.",
  categoryEmpty: "Aún no hay platillos en esta categoría.",
  categoryFallbackNote: "Mostrando todo el menú: las categorías se conectarán al API próximamente.",
  descriptionFallback: "Preparado al momento con ingredientes frescos.",
  menuDescriptions: {
    empanizado: "Rollo empanizado con filadelfia, aguacate y salsa especial.",
    natural: "Rollo natural con cangrejo, pepino y aguacate.",
    especial: "Rollo flameado coronado con aderezo de la casa y ajonjolí.",
    teriyaki: "Platillo con pollo teriyaki, arroz y verduras salteadas.",
    entrada: "Entrada fresca preparada al momento.",
    bebida: "Bebida fría, perfecta para acompañar tus rollos.",
  } as Record<DescriptionKey, string>,

  // ---- Cart drawer ----
  cartHeading: "Tu Pedido",
  cartClose: "Cerrar",
  cartEmpty: "Tu carrito está vacío",
  cartEmptyBody: "Agrega tus rollos favoritos para empezar.",
  serviceTypeLabel: "Tipo de pedido",
  diningOptionLabel: "Tipo de pedido (opcional)",
  diningOptionPlaceholder: "Selecciona una opción",
  diningOptions: ["Domicilio", "Recoger"] as const,
  quantityLabel: "Cantidad",
  increaseAria: "Aumentar cantidad de",
  decreaseAria: "Disminuir cantidad de",
  removeAria: "Quitar del carrito",
  removeLink: "Quitar",
  lineNoteLabel: "Nota del producto (opcional)",
  lineNotePlaceholder: "Ej. + queso crema extra, sin cebolla",
  orderNoteLabel: "Instrucciones especiales (opcional)",
  orderNotePlaceholder: "Instrucciones especiales…",
  subtotalLabel: "Subtotal",
  subtotalEstimate: "Subtotal estimado",
  shippingLabel: "Envío",
  shippingTbd: "A confirmar", // TODO(dev): server-owned delivery_fee_centavos.
  totalLabel: "Total",
  totalEstimateTag: "estimado",
  finalizeButton: "Finalizar Pedido",
  simulatePayButton: "Simular pago",
  simulatePayNote: "Pago simulado · entorno de prueba",
  processingButton: "Procesando pago…",
  paymentsSoon: "Los pagos en línea estarán disponibles pronto.",
  checkoutErrorTitle: "No se pudo registrar el pedido",
  retry: "Reintentar",
  helpPrefix: "¿Necesitas ayuda? Ordena al:",
  whatsappNumber: "667 306 6821",
  articleSingular: "artículo",
  articlePlural: "artículos",
  viewCart: "Ver Carrito",
  mobileBarEmpty: "Agrega algo delicioso",

  // ---- Success (confirmed ONLY by the API response, never a redirect) ----
  orderCreatedHeading: "¡Pedido registrado!",
  orderCreatedNote: "Pago simulado confirmado por el servidor. Tu pedido ya está en cocina.",
  totalConfirmed: "Total confirmado",
  kitchenStateLabel: "Estado en cocina",
  syncStatusLabel: "Sincronización con Loyverse",
  receiptNumberLabel: "Recibo Loyverse",
  folioLabel: "Pedido",
  newOrderButton: "Hacer otro pedido",
  kitchenLink: "Ir a la pantalla de cocina",

  // ---- Menu load: honest error / closed states (block checkout) ----
  menuErrorHeading: "No pudimos cargar el menú",
  menuErrorBody: "No se pudo conectar con el servicio. Revisa la conexión e inténtalo de nuevo.",
  closedHeading: "No estamos aceptando pedidos en este momento",
  closedBody: "El menú no está disponible ahora. Vuelve a intentarlo más tarde.",

  // ---- Profile dropdown ----
  profileMiPerfil: "Mi Perfil",
  profileHistorial: "Historial de Pedidos",
  profileDirecciones: "Direcciones Guardadas",
  profileCerrarSesion: "Cerrar Sesión",
  profileSoon: "Próximamente", // TODO(auth)

  // ---- Order history (static demo data; TODO endpoints in lib/placeholders.ts) ----
  historyHeading: "Historial de Pedidos",
  historyMockNote: "Vista de ejemplo. Se conectará a tu cuenta cuando exista el endpoint de historial y la sesión.",
  historyEmpty: "Aún no tienes pedidos.",
  statusEntregado: "Entregado",
  statusEnCamino: "En camino",
  orderTotalLabel: "Total del pedido",
  reorderButton: "Volver a pedir",
  viewDetailButton: "Ver detalle",
  reorderSoon: "Pronto podrás repetir este pedido. Mientras tanto, vuelve al menú.",
  detailSoon: "El detalle estará disponible cuando exista el endpoint de historial por token público.",

  // ---- Footer ----
  footerOrderPrefix: "Ordena al:",
  promoHeading: "Promociones",
  promoBody: "Pregunta por nuestras promos del día por WhatsApp.",
  aboutHeading: "Nosotros",
  aboutBody: "Rollos y sushi preparados al momento con ingredientes frescos.",
  contactHeading: "Contacto",
  socialFacebook: "Facebook",
  socialInstagram: "Instagram",
  socialWhatsapp: "WhatsApp",

  // ---- Kitchen screen (web-only board; POS orders live in Loyverse KDS) ----
  kitchenMetaTitle: "Cocina · Pedidos web",
  kitchenHeading: "Pantalla de cocina",
  kitchenScopeNote: "Solo pedidos web. Los pedidos del POS se atienden en la KDS de Loyverse.",
  webOrderBadge: "Web",
  pinGateHeading: "Acceso a cocina",
  pinGateSubtitle: "Ingresa el PIN para ver los pedidos.",
  pinLabel: "PIN de cocina",
  pinPlaceholder: "••••",
  pinSubmit: "Entrar",
  pinInvalid: "PIN incorrecto. Intenta de nuevo.",
  pinHint: "El PIN solo se usa durante esta sesión; no se guarda ni se comparte.",
  lockButton: "Bloquear",
  testSoundButton: "Probar sonido",
  awakeHint: "Mantén la tablet encendida y desactiva el bloqueo automático durante el servicio.",
  wakeActive: "Pantalla activa",
  wakeUnsupported: 'Activa "mantener pantalla encendida" en la tablet.',
  connectionError: "No se pudo actualizar la cocina.",
  retryNow: "Reintentar ahora",
  loading: "Cargando pedidos…",
  emptyColumn: "Sin pedidos",
  elapsedCaption: "Tiempo",
  diningCaption: "Servicio",
  noteCaption: "Nota",
  receiptCaption: "Recibo",
  newOrderAnnouncement: "Nuevo pedido recibido",
  lastUpdatePrefix: "Actualizado",

  // ---- Generic ----
  genericError: "Ocurrió un error. Intenta de nuevo.",

  // ---- Label maps (typed against the shared enum sets) ----
  columnTitles: {
    nuevo: "Nuevo",
    en_preparacion: "En preparación",
    listo: "Listo",
    entregado: "Entregado",
  } as Record<KitchenState, string>,

  stateLabels: {
    nuevo: "Nuevo",
    en_preparacion: "En preparación",
    listo: "Listo",
    entregado: "Entregado",
  } as Record<KitchenState, string>,

  syncLabels: {
    pending: "Pendiente",
    synced: "Sincronizado",
    failed: "Con reintento",
  } as Record<SyncStatus, string>,

  advanceLabels: {
    nuevo: "Iniciar preparación",
    en_preparacion: "Marcar listo",
    listo: "Marcar entregado",
    entregado: "",
  } as Record<KitchenState, string>,
} as const;
