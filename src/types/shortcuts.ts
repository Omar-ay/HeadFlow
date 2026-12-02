export type ShortcutActionId =
  | 'undo'
  | 'redo'
  | 'addPipe'
  | 'addFitting'
  | 'addEquipment'
  | 'addRiser'
  | 'addDivider'
  | 'duplicateLastRow'
  | 'deleteActiveItem'
  | 'toggleUnits'
  | 'toggleDarkMode'
  | 'openReferences'
  | 'openSettings'
  | 'saveJson'
  | 'exportExcel'
  | 'exportPdf';

export type ShortcutCategory = 'Editing' | 'Navigation' | 'Export' | 'View';

export interface ShortcutBinding {
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
  /** Normalized key string (e.g. 'D', 'P', 'F', 'Q', 'I', 'B', 'U', 'T', 'E', 'S', 'R', 'K', 'Backspace'). */
  key: string;
}

export interface ShortcutActionMeta {
  id: ShortcutActionId;
  label: string;
  description: string;
  category: ShortcutCategory;
  defaultBinding: ShortcutBinding;
}

export interface ShortcutConfig {
  version: 2;
  bindings: Record<ShortcutActionId, ShortcutBinding>;
}

export interface BrowserReservedWarning {
  isReserved: boolean;
  reason?: string;
}
