import type { PathPoint } from '@/domain/installation/routePath';
import type { ElementRow, ElementType, RouteRow } from '@/data/model';
import type { RepoContext } from '@/data/repositories/common';
import {
  createElement,
  createRoute,
  deleteElement,
  deleteRoute,
  restoreRow,
  routesLinkedTo,
  updateElement,
  updateRoute,
  type Placement,
} from '@/data/repositories/installation';
import { updateLocal } from '@/data/sync/mutations';
import type { Command } from './history';

/** Órdenes del editor: cada una aplica un cambio y sabe revertirlo. */

export function addElementCommand(
  ctx: RepoContext,
  input: { roomId: string; type: ElementType; placement: Placement; circuitId?: string | null },
  label: string,
  onCreated?: (row: ElementRow) => void,
): Command {
  let row: ElementRow | null = null;
  return {
    label,
    async redo() {
      if (row) await restoreRow(ctx, 'elements', row);
      else {
        row = await createElement(ctx, input);
        onCreated?.(row);
      }
    },
    async undo() {
      if (row) await deleteElement(ctx, row.id);
    },
  };
}

export type ElementPatch = Partial<
  Pick<ElementRow, 'surface' | 'wall_id' | 'u_mm' | 'v_mm' | 'x_mm' | 'y_mm' | 'type' | 'circuit_id' | 'notes' | 'status' | 'validated_by' | 'validated_at' | 'origin'>
>;

export function updateElementCommand(ctx: RepoContext, id: string, before: ElementPatch, after: ElementPatch, label: string): Command {
  return {
    label,
    redo: () => updateElement(ctx, id, after),
    undo: () => updateElement(ctx, id, before),
  };
}

export async function deleteElementCommand(ctx: RepoContext, row: ElementRow, label: string): Promise<Command> {
  const links = (await routesLinkedTo(ctx.db, row.id)).map((r) => ({ id: r.id, from: r.from_element_id, to: r.to_element_id }));
  return {
    label,
    redo: () => deleteElement(ctx, row.id),
    async undo() {
      await restoreRow(ctx, 'elements', row);
      for (const link of links) {
        if (await ctx.db.routes.get(link.id)) await updateLocal(ctx.db, 'routes', link.id, { from_element_id: link.from, to_element_id: link.to });
      }
    },
  };
}

export function addRouteCommand(ctx: RepoContext, input: Parameters<typeof createRoute>[1], label: string, onCreated?: (row: RouteRow) => void): Command {
  let row: RouteRow | null = null;
  return {
    label,
    async redo() {
      if (row) await restoreRow(ctx, 'routes', row);
      else {
        row = await createRoute(ctx, input);
        onCreated?.(row);
      }
    },
    async undo() {
      if (row) await deleteRoute(ctx, row.id);
    },
  };
}

export type RoutePatch = Partial<Pick<RouteRow, 'channel_type' | 'nominal_diameter_mm' | 'circuit_id' | 'notes' | 'from_element_id' | 'to_element_id'>> & {
  path?: readonly PathPoint[];
};

export function updateRouteCommand(ctx: RepoContext, id: string, before: RoutePatch, after: RoutePatch, label: string): Command {
  return {
    label,
    redo: () => updateRoute(ctx, id, after),
    undo: () => updateRoute(ctx, id, before),
  };
}

export function deleteRouteCommand(ctx: RepoContext, row: RouteRow, label: string): Command {
  return {
    label,
    redo: () => deleteRoute(ctx, row.id),
    undo: () => restoreRow(ctx, 'routes', row),
  };
}

/** Varias órdenes como una sola (p. ej. «Aceptar todas las propuestas»). */
export function batchCommand(label: string, commands: readonly Command[]): Command {
  return {
    label,
    async redo() {
      for (const c of commands) await c.redo();
    },
    async undo() {
      for (const c of [...commands].reverse()) await c.undo();
    },
  };
}
