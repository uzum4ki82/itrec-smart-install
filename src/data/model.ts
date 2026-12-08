import type { Enums, Tables } from './supabase/database.types';

export type ProfileRow = Tables<'profiles'>;
export type ClientRow = Tables<'clients'>;
export type ProjectRow = Tables<'projects'>;
export type ProjectVersionRow = Tables<'project_versions'>;
export type RoomRow = Tables<'rooms'>;
export type WallRow = Tables<'walls'>;
export type PhotoRow = Tables<'photos'>;
export type MeasurementRow = Tables<'measurements'>;
export type CircuitRow = Tables<'circuits'>;
export type ElementRow = Tables<'elements'>;
export type RouteRow = Tables<'routes'>;
export type SupplierRow = Tables<'suppliers'>;
export type MaterialRow = Tables<'materials'>;
export type EstimateRow = Tables<'estimates'>;
export type EstimateItemRow = Tables<'estimate_items'>;

export type ProjectStatus = Enums<'project_status'>;
export type InstallationType = Enums<'installation_type'>;
export type RoomType = Enums<'room_type'>;
export type TriState = Enums<'tri_state'>;
export type CalibrationQuality = Enums<'calibration_quality'>;
export type MeasurementKind = Enums<'measurement_kind'>;
export type ElementType = Enums<'element_type'>;
export type SurfaceKind = Enums<'surface_kind'>;
export type ChannelType = Enums<'channel_type'>;
export type DataOrigin = Enums<'data_origin'>;
export type ReviewStatus = Enums<'review_status'>;
export type MaterialCategory = Enums<'material_category'>;
export type EstimateStatus = Enums<'estimate_status'>;

/** Tablas que se replican en el dispositivo, en orden de dependencias. */
export const SYNC_TABLES = ['profiles', 'clients', 'projects', 'project_versions', 'rooms', 'walls', 'photos', 'measurements', 'circuits', 'elements', 'routes', 'suppliers', 'materials', 'estimates', 'estimate_items'] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

export interface RowByTable {
  profiles: ProfileRow;
  clients: ClientRow;
  projects: ProjectRow;
  project_versions: ProjectVersionRow;
  rooms: RoomRow;
  walls: WallRow;
  photos: PhotoRow;
  measurements: MeasurementRow;
  circuits: CircuitRow;
  elements: ElementRow;
  routes: RouteRow;
  suppliers: SupplierRow;
  materials: MaterialRow;
  estimates: EstimateRow;
  estimate_items: EstimateItemRow;
}

/** Campos que gestiona el servidor y nunca se envían en un cambio. */
export const SERVER_FIELDS = ['owner_id', 'created_at', 'updated_at', 'version', 'margin_pct'] as const;
