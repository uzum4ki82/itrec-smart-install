export const loaders = {
  dashboard: () => import('@/features/dashboard/DashboardScreen'),
  projects: () => import('@/features/projects/ProjectsScreen'),
  newProject: () => import('@/features/projects/NewProjectScreen'),
  projectDetail: () => import('@/features/projects/ProjectDetailScreen'),
  room: () => import('@/features/rooms/RoomScreen'),
  clients: () => import('@/features/clients/ClientsScreen'),
  clientDetail: () => import('@/features/clients/ClientDetailScreen'),
  settings: () => import('@/features/settings/SettingsScreen'),
  wallPhotos: () => import('@/features/photos/WallPhotosScreen'),
  photo: () => import('@/features/photos/PhotoScreen'),
  capture: () => import('@/features/photos/CaptureScreen'),
  measurements: () => import('@/features/photos/MeasurementsScreen'),
  roomEditor: () => import('@/features/editor/RoomEditorScreen'),
  editorPicker: () => import('@/features/editor/EditorPickerScreen'),
  quantities: () => import('@/features/quantities/ProjectQuantitiesScreen'),
  catalog: () => import('@/features/catalog/CatalogScreen'),
  estimates: () => import('@/features/estimates/EstimatesScreen'),
  estimate: () => import('@/features/estimates/EstimateScreen'),
  documents: () => import('@/features/documents/DocumentsScreen'),
};

/**
 * Descarga en segundo plano el resto de pantallas tras el arranque, para que la
 * navegación funcione aunque la conexión se pierda antes de que el service worker
 * tome el control (primera visita).
 */
export function prefetchScreens(): void {
  for (const load of Object.values(loaders)) void load().catch(() => undefined);
}

