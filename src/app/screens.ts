/**
 * Registro único de pantallas del MVP.
 * Cada pantalla declara la fase en la que pasa a ser funcional; mientras no lo sea,
 * la interfaz la muestra como pendiente (regla: ningún botón decorativo sin función).
 */
export type NavSlot = 'primary' | 'secondary' | 'none';

export interface ScreenDef {
  readonly id: string;
  readonly path: string;
  readonly title: string;
  readonly summary: string;
  /** Fase del roadmap en la que la pantalla queda operativa. */
  readonly phase: number;
  readonly nav: NavSlot;
}

export const SCREENS = [
  { id: 'dashboard', path: '/', title: 'Inicio', summary: 'Proyectos recientes, cambios pendientes de sincronizar y acceso rápido a un nuevo proyecto.', phase: 3, nav: 'primary' },
  { id: 'projects', path: '/proyectos', title: 'Proyectos', summary: 'Lista con búsqueda, filtros por estado y proyectos archivados.', phase: 3, nav: 'primary' },
  { id: 'clients', path: '/clientes', title: 'Clientes', summary: 'Alta y edición de clientes y consulta de sus proyectos.', phase: 3, nav: 'primary' },
  { id: 'settings', path: '/ajustes', title: 'Ajustes', summary: 'Datos de empresa, IVA por defecto, holguras, reservas y tablas normativas.', phase: 3, nav: 'primary' },
  { id: 'login', path: '/acceso', title: 'Acceso', summary: 'Inicio de sesión con correo y contraseña (alta por invitación).', phase: 2, nav: 'none' },
  { id: 'reset-password', path: '/restablecer', title: 'Restablecer contraseña', summary: 'Crear una contraseña nueva desde el enlace recibido por correo.', phase: 2, nav: 'none' },
  { id: 'new-project', path: '/proyectos/nuevo', title: 'Nuevo proyecto', summary: 'Cliente, dirección y tipo de instalación con el mínimo de campos.', phase: 3, nav: 'secondary' },
  { id: 'project-detail', path: '/proyectos/:projectId', title: 'Proyecto', summary: 'Datos, estado, observaciones, habitaciones y versiones del proyecto.', phase: 3, nav: 'none' },
  { id: 'client-detail', path: '/clientes/:clientId', title: 'Cliente', summary: 'Ficha del cliente y sus proyectos.', phase: 3, nav: 'none' },
  { id: 'rooms', path: '/proyectos/:projectId/habitaciones/:roomId', title: 'Habitación', summary: 'Datos de la estancia y medidas reales de cada pared.', phase: 3, nav: 'none' },
  { id: 'capture', path: '/captura', title: 'Captura fotográfica', summary: 'Cámara o importación de fotos asignadas a una pared, conservando el original.', phase: 4, nav: 'secondary' },
  { id: 'measurements', path: '/mediciones', title: 'Mediciones', summary: 'Estado de medidas y calibración de todas las paredes, con indicador de calidad.', phase: 4, nav: 'secondary' },
  { id: 'wall-photos', path: '/proyectos/:projectId/habitaciones/:roomId/paredes/:wallId', title: 'Pared', summary: 'Fotos de una pared y su estado de calibración.', phase: 4, nav: 'none' },
  { id: 'photo', path: '/proyectos/:projectId/habitaciones/:roomId/paredes/:wallId/fotos/:photoId', title: 'Foto', summary: 'Calibración y medidas sobre una foto.', phase: 4, nav: 'none' },
  { id: 'room-editor', path: '/proyectos/:projectId/habitaciones/:roomId/editor', title: 'Editor de la habitación', summary: 'Alzados, planta y foto sincronizados: elementos, recorridos, circuitos y deshacer.', phase: 5, nav: 'none' },
  { id: 'photo-editor', path: '/editor-foto', title: 'Editor de fotografías', summary: 'Elementos y recorridos sobre la foto calibrada, sincronizados con el plano.', phase: 5, nav: 'secondary' },
  { id: 'plan-editor', path: '/editor-plano', title: 'Editor de planos 2D', summary: 'Planta y alzados desarrollados a escala con deshacer y rehacer.', phase: 5, nav: 'secondary' },
  { id: 'project-quantities', path: '/proyectos/:projectId/mediciones', title: 'Mediciones del proyecto', summary: 'Rozas, canalizaciones, conductores por circuito y sección, cajas, mecanismos y accesorios, con su origen.', phase: 8, nav: 'none' },
  { id: 'materials', path: '/materiales', title: 'Materiales', summary: 'Catálogo editable con precios introducidos por ITREC e importación CSV.', phase: 9, nav: 'secondary' },
  { id: 'estimates', path: '/presupuestos', title: 'Presupuestos', summary: 'Materiales, mano de obra, desplazamientos, descuentos, base imponible, IVA y total.', phase: 9, nav: 'secondary' },
  { id: 'estimate', path: '/proyectos/:projectId/presupuestos/:estimateId', title: 'Presupuesto', summary: 'Partidas desde las mediciones, precios del catálogo, totales, emisión con versión fija y revisiones.', phase: 9, nav: 'none' },
  { id: 'documents', path: '/documentos', title: 'Documentos', summary: 'Foto anotada, plano 2D, materiales, mediciones y presupuesto en PDF.', phase: 10, nav: 'secondary' },
] as const satisfies readonly ScreenDef[];

export type ScreenId = (typeof SCREENS)[number]['id'];

/** Fase de desarrollo actualmente completada. Se actualiza al cerrar cada fase. */
export const COMPLETED_PHASE = 10;

export function isScreenAvailable(screen: ScreenDef, completedPhase: number = COMPLETED_PHASE): boolean {
  return screen.phase <= completedPhase;
}
