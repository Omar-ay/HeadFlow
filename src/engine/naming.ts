import type { WorkspaceItem } from '../types';

/**
 * Resolves effective display reference labels for all non-divider workspace items:
 * - Uses trimmed manual `refName` when provided.
 * - Otherwise auto-assigns sequential labels per kind:
 *   - PIPE: 1P, 2P, 3P...
 *   - FITTING: 1F, 2F, 3F...
 *   - EQUIPMENT: 1X, 2X, 3X...
 */
export function getEffectiveRefMap(items: readonly WorkspaceItem[]): Map<string, string> {
  const refMap = new Map<string, string>();
  let pipeCount = 0;
  let fittingCount = 0;
  let equipmentCount = 0;

  for (const item of items) {
    if (item.kind === 'DIVIDER') continue;

    if (item.kind === 'PIPE') {
      pipeCount += 1;
      const manual = item.refName.trim();
      refMap.set(item.id, manual.length > 0 ? manual : `${pipeCount}P`);
    } else if (item.kind === 'FITTING') {
      fittingCount += 1;
      const manual = item.refName.trim();
      refMap.set(item.id, manual.length > 0 ? manual : `${fittingCount}F`);
    } else if (item.kind === 'EQUIPMENT') {
      equipmentCount += 1;
      const manual = item.refName.trim();
      refMap.set(item.id, manual.length > 0 ? manual : `${equipmentCount}X`);
    }
  }

  return refMap;
}
