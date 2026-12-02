import type { EquipmentCategory, EquipmentLossMode } from '../../types';

export interface EquipmentCategoryMeta {
  id: EquipmentCategory;
  label: string;
  shortLabel: string;
  defaultName: string;
  defaultMode: EquipmentLossMode;
  badgeClass: string;
}

export const EQUIPMENT_CATEGORIES: readonly EquipmentCategoryMeta[] = [
  {
    id: 'PUMP',
    label: 'Pump',
    shortLabel: 'Pump',
    defaultName: 'PUMP-01 Centrifugal Pump',
    defaultMode: 'DATASHEET_DP',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
  },
  {
    id: 'HEX',
    label: 'Heat Exchanger (HEX)',
    shortLabel: 'HEX',
    defaultName: 'HEX-01 Plate Heat Exchanger',
    defaultMode: 'DATASHEET_DP',
    badgeClass:
      'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800/60',
  },
  {
    id: 'FAHU',
    label: 'Fresh Air Handling Unit (FAHU)',
    shortLabel: 'FAHU',
    defaultName: 'FAHU-01 CHW Cooling Coil',
    defaultMode: 'DATASHEET_DP',
    badgeClass:
      'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800/60',
  },
  {
    id: 'AHU',
    label: 'Air Handling Unit (AHU)',
    shortLabel: 'AHU',
    defaultName: 'AHU-01 CHW Cooling Coil',
    defaultMode: 'DATASHEET_DP',
    badgeClass:
      'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800/60',
  },
  {
    id: 'CHILLER_EVAP',
    label: 'Chiller Evaporator',
    shortLabel: 'Chiller',
    defaultName: 'CH-01 Chiller Evaporator',
    defaultMode: 'DATASHEET_DP',
    badgeClass:
      'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800/60',
  },
  {
    id: 'FCU',
    label: 'Fan Coil Unit (FCU)',
    shortLabel: 'FCU',
    defaultName: 'FCU-01 Terminal Coil',
    defaultMode: 'DATASHEET_DP',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60',
  },
  {
    id: 'CUSTOM',
    label: 'Custom Equipment / Specialty',
    shortLabel: 'Custom',
    defaultName: 'EQ-01 Custom Component',
    defaultMode: 'DATASHEET_DP',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
];

export const EQUIPMENT_CATEGORY_MAP: Record<EquipmentCategory, EquipmentCategoryMeta> =
  Object.fromEntries(EQUIPMENT_CATEGORIES.map((c) => [c.id, c])) as Record<
    EquipmentCategory,
    EquipmentCategoryMeta
  >;
