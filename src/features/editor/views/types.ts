import type { RoomLayout } from '@/domain/installation/roomLayout';
import type { PathPoint } from '@/domain/installation/routePath';
import type { ElementRow, RouteRow, TriState } from '@/data/model';

export type Selection = { readonly kind: 'element' | 'route'; readonly id: string } | null;

/** Lo que comparten las tres vistas del editor: el mismo modelo, distinta proyección. */
export interface DesignViewProps {
  readonly layout: RoomLayout;
  readonly structural: ReadonlyMap<string, TriState>;
  readonly elements: readonly ElementRow[];
  readonly routes: readonly RouteRow[];
  readonly draft: readonly PathPoint[];
  readonly selection: Selection;
  /** Toque sobre el lienzo, ya convertido a un punto del modelo (o null si cae fuera). */
  readonly onPoint: (p: PathPoint) => void;
  readonly onTapElement: (id: string) => void;
  readonly onTapRoute: (id: string) => void;
  readonly onMoveElement: (id: string, p: PathPoint) => void;
  readonly onMoveVertex: (routeId: string, index: number, p: PathPoint) => void;
}

export const NAVY = '#183250';
export const STRUCTURAL = '#b91c1c';
export const DRAFT = '#f59e0b';
export const PROPOSAL = '#7c3aed';
