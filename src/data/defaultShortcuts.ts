import type {
  BrowserReservedWarning,
  ShortcutActionId,
  ShortcutActionMeta,
  ShortcutBinding,
  ShortcutConfig,
} from '../types';

export const SHORTCUT_ACTIONS: readonly ShortcutActionMeta[] = [
  {
    id: 'undo',
    label: 'Undo Last Change',
    description: 'Reverts the most recent workspace or settings edit.',
    category: 'Editing',
    defaultBinding: { ctrl: true, alt: false, shift: false, meta: false, key: 'Z' },
  },
  {
    id: 'redo',
    label: 'Redo Change',
    description: 'Reapplies the most recently undone workspace or settings edit.',
    category: 'Editing',
    defaultBinding: { ctrl: true, alt: false, shift: false, meta: false, key: 'Y' },
  },
  {
    id: 'duplicateLastRow',
    label: 'Duplicate Active / Last Row',
    description: 'Duplicates the currently active (or last) workspace row with all settings.',
    category: 'Editing',
    defaultBinding: { ctrl: true, alt: false, shift: false, meta: false, key: 'D' },
  },
  {
    id: 'addPipe',
    label: 'Add Pipe Row',
    description: 'Inserts a new pipe row into the calculation workspace.',
    category: 'Editing',
    defaultBinding: { ctrl: false, alt: true, shift: false, meta: false, key: 'P' },
  },
  {
    id: 'addFitting',
    label: 'Add Fitting Row',
    description: 'Opens the Visual Fitting Picker modal to add an independent or linked fitting.',
    category: 'Editing',
    defaultBinding: { ctrl: false, alt: true, shift: false, meta: false, key: 'F' },
  },
  {
    id: 'addEquipment',
    label: 'Add Equipment / Valve Row',
    description: 'Opens the Equipment & Valve editor to add an equipment or control/balancing valve row.',
    category: 'Editing',
    defaultBinding: { ctrl: false, alt: true, shift: false, meta: false, key: 'Q' },
  },
  {
    id: 'addRiser',
    label: 'Add Floor-by-Floor Riser',
    description: 'Opens the Riser Generator modal to insert multi-floor pipe and tee rows.',
    category: 'Editing',
    defaultBinding: { ctrl: false, alt: true, shift: false, meta: false, key: 'I' },
  },
  {
    id: 'addDivider',
    label: 'Add Section Divider',
    description: 'Inserts a colored section divider row with automatic head loss subtotals.',
    category: 'Editing',
    defaultBinding: { ctrl: false, alt: true, shift: false, meta: false, key: 'B' },
  },
  {
    id: 'deleteActiveItem',
    label: 'Delete Active Row',
    description: 'Removes the currently selected workspace row.',
    category: 'Editing',
    defaultBinding: { ctrl: false, alt: true, shift: false, meta: false, key: 'Backspace' },
  },
  {
    id: 'toggleUnits',
    label: 'Toggle SI / US Customary Units',
    description: 'Switches display units cleanly between SI Metric and US Customary.',
    category: 'View',
    defaultBinding: { ctrl: false, alt: true, shift: false, meta: false, key: 'U' },
  },
  {
    id: 'toggleDarkMode',
    label: 'Toggle Light / Dark Theme',
    description: 'Switches the interface between light mode and high-contrast dark mode.',
    category: 'View',
    defaultBinding: { ctrl: false, alt: true, shift: false, meta: false, key: 'T' },
  },
  {
    id: 'openReferences',
    label: 'Open Standards & References',
    description: 'Toggles the built-in ASME / ASHRAE / Crane TP-410 Standards & References drawer.',
    category: 'Navigation',
    defaultBinding: { ctrl: false, alt: true, shift: false, meta: false, key: 'R' },
  },
  {
    id: 'openSettings',
    label: 'Open Settings & Shortcuts',
    description: 'Opens the Settings, Project Info, and Keyboard Shortcuts modal.',
    category: 'Navigation',
    defaultBinding: { ctrl: false, alt: true, shift: false, meta: false, key: 'K' },
  },
  {
    id: 'saveJson',
    label: 'Save Project JSON',
    description: 'Downloads the current calculation project as a .chwp.json file.',
    category: 'Export',
    defaultBinding: { ctrl: true, alt: false, shift: false, meta: false, key: 'S' },
  },
  {
    id: 'exportExcel',
    label: 'Export Excel Calculation (.xlsx)',
    description: 'Generates and downloads the styled multi-sheet Excel workbook with live formulas.',
    category: 'Export',
    defaultBinding: { ctrl: false, alt: true, shift: false, meta: false, key: 'E' },
  },
  {
    id: 'exportPdf',
    label: 'Export PDF Report (.pdf)',
    description: 'Generates and downloads the A4 landscape engineering calculation PDF report.',
    category: 'Export',
    defaultBinding: { ctrl: false, alt: true, shift: true, meta: false, key: 'P' },
  },
];

export const DEFAULT_SHORTCUT_BINDINGS: Record<ShortcutActionId, ShortcutBinding> =
  Object.fromEntries(
    SHORTCUT_ACTIONS.map((action) => [action.id, { ...action.defaultBinding }]),
  ) as Record<ShortcutActionId, ShortcutBinding>;

export const DEFAULT_SHORTCUT_CONFIG: ShortcutConfig = {
  version: 2,
  bindings: DEFAULT_SHORTCUT_BINDINGS,
};

export function normalizeShortcutKey(rawKey: string): string {
  if (!rawKey) return '';
  if (rawKey === ' ') return 'Space';
  if (rawKey.length === 1) return rawKey.toUpperCase();
  const map: Record<string, string> = {
    Esc: 'Escape',
    Del: 'Delete',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
  };
  return map[rawKey] ?? rawKey;
}

export function formatShortcutBinding(binding: ShortcutBinding, isMac = false): string {
  const parts: string[] = [];
  if (binding.ctrl) parts.push(isMac ? '⌃' : 'Ctrl');
  if (binding.alt) parts.push(isMac ? '⌥' : 'Alt');
  if (binding.shift) parts.push(isMac ? '⇧' : 'Shift');
  if (binding.meta) parts.push(isMac ? '⌘' : 'Win');
  if (binding.key) parts.push(normalizeShortcutKey(binding.key));
  return parts.join(isMac ? '' : '+');
}

export function bindingsEqual(a: ShortcutBinding, b: ShortcutBinding): boolean {
  return (
    a.ctrl === b.ctrl &&
    a.alt === b.alt &&
    a.shift === b.shift &&
    a.meta === b.meta &&
    normalizeShortcutKey(a.key) === normalizeShortcutKey(b.key)
  );
}

export function matchesKeyboardEvent(
  event: {
    ctrlKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    metaKey: boolean;
    key: string;
  },
  binding: ShortcutBinding,
): boolean {
  const normalizedEventKey = normalizeShortcutKey(event.key);
  const normalizedBindingKey = normalizeShortcutKey(binding.key);
  if (!normalizedBindingKey || normalizedEventKey !== normalizedBindingKey) {
    return false;
  }
  return (
    event.ctrlKey === binding.ctrl &&
    event.altKey === binding.alt &&
    event.shiftKey === binding.shift &&
    event.metaKey === binding.meta
  );
}

/**
 * Checks whether a shortcut chord is typically intercepted by web browsers or the OS
 * before web applications can handle it (e.g. Ctrl+N, Ctrl+W, Ctrl+T).
 */
export function getBrowserReservedWarning(binding: ShortcutBinding): BrowserReservedWarning {
  const key = normalizeShortcutKey(binding.key);
  const ctrlOrMeta = binding.ctrl || binding.meta;

  if (ctrlOrMeta && !binding.alt && !binding.shift) {
    const hardReserved: Record<string, string> = {
      N: 'Ctrl+N opens a new browser window and cannot be reliably overridden.',
      W: 'Ctrl+W closes the current browser tab and cannot be overridden.',
      T: 'Ctrl+T opens a new browser tab and cannot be overridden.',
      R: 'Ctrl+R reloads the page; prefer Alt-based chords to avoid accidental reloads.',
      L: 'Ctrl+L focuses the browser address bar.',
      Q: 'Ctrl+Q / Cmd+Q quits the browser on several platforms.',
      Tab: 'Ctrl+Tab switches browser tabs and cannot be overridden.',
    };
    if (hardReserved[key]) {
      return { isReserved: true, reason: hardReserved[key] };
    }
  }

  if (ctrlOrMeta && binding.shift && !binding.alt) {
    const shiftReserved: Record<string, string> = {
      N: 'Ctrl+Shift+N opens a new incognito/private browser window.',
      T: 'Ctrl+Shift+T reopens the last closed browser tab.',
      W: 'Ctrl+Shift+W closes the entire browser window.',
      I: 'Ctrl+Shift+I toggles browser Developer Tools.',
    };
    if (shiftReserved[key]) {
      return { isReserved: true, reason: shiftReserved[key] };
    }
  }

  if (binding.alt && !ctrlOrMeta && !binding.shift && key === 'F4') {
    return { isReserved: true, reason: 'Alt+F4 closes the OS window and cannot be overridden.' };
  }

  return { isReserved: false };
}

/**
 * Finds other shortcut action IDs that share the same chord as candidateBinding.
 */
export function findShortcutConflicts(
  bindings: Record<ShortcutActionId, ShortcutBinding>,
  candidateAction: ShortcutActionId,
  candidateBinding: ShortcutBinding,
): ShortcutActionId[] {
  return (Object.keys(bindings) as ShortcutActionId[]).filter(
    (actionId) => actionId !== candidateAction && bindingsEqual(bindings[actionId], candidateBinding),
  );
}
