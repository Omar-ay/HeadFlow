import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Gauge,
  Info,
  Keyboard,
  Palette,
  RotateCcw,
  Search,
  Settings,
  SlidersHorizontal,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEFAULT_KV_CATALOG_CONFIG,
  type AshraeVelocityLimitSpec,
  type AshraeVelocityProfile,
  type KvCatalogConfig,
  type KvManufacturerId,
  type KvValveCategory,
  type ShortcutActionId,
  type ShortcutActionMeta,
  type ShortcutBinding,
  type ShortcutCategory,
} from '../../types';
import {
  APP_THEMES,
  ASHRAE_MAX_FRICTION_RATE_PA_PER_M,
  ASHRAE_RECOMMENDED_FRICTION_RANGE,
  ASHRAE_VELOCITY_PROFILES,
  DEFAULT_SHORTCUT_BINDINGS,
  KV_CATALOG_DISCLAIMER,
  KV_MANUFACTURER_MAP,
  KV_MANUFACTURERS,
  KV_VALVE_CATEGORIES,
  SHORTCUT_ACTIONS,
  bindingsEqual,
  findShortcutConflicts,
  formatShortcutBinding,
  getBrowserReservedWarning,
  normalizeShortcutKey,
  type AppThemeSpec,
} from '../../data';
import {
  frictionRateFromDisplay,
  frictionRateToDisplay,
  frictionRateUnitLabel,
} from '../../engine';
import { useProject, useShortcuts } from '../../state';
import { KeyCap, NumericInput } from '../common';
import { KvTableViewer } from '../references/KvTableViewer';
import { SegmentedControl } from '../ui';

export type SettingsTabId = 'general' | 'themes' | 'limits' | 'valveKv' | 'shortcuts';

export interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: SettingsTabId;
}

type GeneralSettingId =
  | 'unitSystem'
  | 'viscosityUnit'
  | 'linkQuantity'
  | 'autoSizeNewPipes'
  | 'autosave';
type ValveKvSettingId = 'globalPreset' | 'overrides' | 'previewTables';
type PumpSettingId =
  | 'autoSizeFrictionLimit'
  | 'safetyFactor'
  | 'pumpEfficiency'
  | 'motorEfficiency'
  | 'includeMotorPower';

interface SearchableSettingMeta<T extends string> {
  id: T;
  searchText: string;
}

const AUTOSAVE_INTERVAL_CHIPS = [1, 2, 5, 10, 15, 30] as const;

const ALL_MANUFACTURER_SEARCH_TERMS = [
  'Crane',
  'Crane Fluid Systems',
  'Maplef',
  'Herz',
  'HERZ Armaturen',
  'Danfoss',
  'IMI',
  'IMI TA',
  'IMI Hydronic',
  'Oventrop',
  'Bray',
  'Bray Controls',
].join(' ');

const GENERAL_SETTING_SEARCH_META: readonly SearchableSettingMeta<GeneralSettingId>[] = [
  {
    id: 'unitSystem',
    searchText:
      'Unit System SI Metric US Customary GPM L/s m3/h m³/h kPa bar psi DN m/s ft/s Pa/m ft/100 ft kW HP Flow Unit Pressure Unit Power Conversion',
  },
  {
    id: 'viscosityUnit',
    searchText:
      'Custom Fluid Viscosity Unit Dynamic Viscosity cP centipoise Pa·s Pa.s Pas 0.001',
  },
  {
    id: 'linkQuantity',
    searchText:
      'Link Parent/Child Quantity Multiply linked child quantity parent pipe fitting qty count',
  },
  {
    id: 'autoSizeNewPipes',
    searchText:
      'Auto-Size New Pipes auto size newly added pipe NPS diameter default off',
  },
  {
    id: 'autosave',
    searchText:
      'autosave auto save interval minutes 5 1 2 10 15 30 file saving linked background timer',
  },
];

const VALVE_KV_SEARCH_META: readonly SearchableSettingMeta<ValveKvSettingId>[] = [
  {
    id: 'globalPreset',
    searchText: `Valve Kv Catalog Global Manufacturer Preset ${ALL_MANUFACTURER_SEARCH_TERMS} valve valves strainer`,
  },
  {
    id: 'overrides',
    searchText: `Valve Kv Per-Valve Type Overrides DRV Balancing Butterfly Ball Wafer Lift Check Y-Strainer Y strainer Crane fallback ${ALL_MANUFACTURER_SEARCH_TERMS}`,
  },
  {
    id: 'previewTables',
    searchText: `Valve Kv Preview Kv Tables datasheet reference disclaimer valve strainer ${ALL_MANUFACTURER_SEARCH_TERMS}`,
  },
];

const PUMP_SETTING_SEARCH_META: readonly SearchableSettingMeta<PumpSettingId>[] = [
  {
    id: 'autoSizeFrictionLimit',
    searchText:
      'Auto-Size Friction Limit Rate Pa/m ft/100 ft 400 250 custom friction cap pipe sizing',
  },
  {
    id: 'safetyFactor',
    searchText:
      'Safety Factor Percentage Margin Pump Design Power Basis Head %',
  },
  {
    id: 'pumpEfficiency',
    searchText:
      'Pump Efficiency Hydraulic Shaft Power Design Basis kW HP %',
  },
  {
    id: 'motorEfficiency',
    searchText:
      'Motor Efficiency Electrical Input Power Design Basis kW HP %',
  },
  {
    id: 'includeMotorPower',
    searchText:
      'Include Motor Input Power Calculate electrical motor input power hydraulic shaft kW HP',
  },
];

const CATEGORIES: readonly ShortcutCategory[] = ['Editing', 'Navigation', 'Export', 'View'];
const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta']);

const CLEAN_SHORTCUT_DESCRIPTIONS: Partial<Record<ShortcutActionId, string>> = {
  openReferences: 'Toggles the built-in engineering references drawer.',
};

function matchesSearchTokens(searchableText: string, tokens: readonly string[]): boolean {
  if (tokens.length === 0) return true;
  const haystack = searchableText.toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

function buildAshraeSearchText(spec: AshraeVelocityLimitSpec): string {
  const numericCompact = `${spec.label} ${spec.shortLabel} ${spec.description}`.replace(/,/g, '');
  return [
    'ASHRAE Limit Velocity Profile',
    spec.profile,
    spec.label,
    spec.shortLabel,
    spec.description,
    numericCompact,
    `${spec.maxVelocityMs.toFixed(1)} m/s`,
    `${spec.maxVelocityFts.toFixed(1)} ft/s`,
    'DN 50 1.2 m/s 4.0 ft/s pipe noise erosion',
  ].join(' ');
}

export function SettingsModal({
  isOpen,
  onClose,
  initialTab = 'general',
}: SettingsModalProps) {
  const {
    state,
    summary,
    dispatch,
    autosavePrefs,
    setAutosavePrefs,
    savedFileName,
    lastSavedAt,
  } = useProject();
  const { config, isMac, setIsRecording, updateBinding, resetBinding, resetAllBindings } =
    useShortcuts();

  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [recordingAction, setRecordingAction] = useState<ShortcutActionId | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [kvOverridesOpen, setKvOverridesOpen] = useState(true);
  const [kvPreviewOpen, setKvPreviewOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      const frame = requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
      return () => cancelAnimationFrame(frame);
    }
    setRecordingAction(null);
    setSearchQuery('');
  }, [isOpen, initialTab]);

  useEffect(() => {
    setIsRecording(isOpen && recordingAction !== null);
    return () => setIsRecording(false);
  }, [isOpen, recordingAction, setIsRecording]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !recordingAction) {
        if (searchQuery.length > 0) {
          event.preventDefault();
          setSearchQuery('');
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, recordingAction, searchQuery, onClose]);

  useEffect(() => {
    if (!recordingAction) return;

    const handleCapture = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();

      if (
        event.key === 'Escape' &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey &&
        !event.metaKey
      ) {
        setRecordingAction(null);
        return;
      }

      if (MODIFIER_KEYS.has(event.key)) {
        return;
      }

      const normalizedKey = normalizeShortcutKey(event.key);
      if (!normalizedKey) return;

      const candidate: ShortcutBinding = {
        ctrl: event.ctrlKey,
        alt: event.altKey,
        shift: event.shiftKey,
        meta: event.metaKey,
        key: normalizedKey,
      };

      updateBinding(recordingAction, candidate);
      setRecordingAction(null);
    };

    window.addEventListener('keydown', handleCapture, true);
    return () => window.removeEventListener('keydown', handleCapture, true);
  }, [recordingAction, updateBinding]);

  const trimmedQuery = searchQuery.trim();
  const isSearching = trimmedQuery.length > 0;
  const searchTokens = useMemo(
    () => (isSearching ? trimmedQuery.toLowerCase().split(/\s+/).filter(Boolean) : []),
    [isSearching, trimmedQuery],
  );

  const matchingGeneralIds = useMemo(() => {
    if (!isSearching) return [] as GeneralSettingId[];
    return GENERAL_SETTING_SEARCH_META.filter((item) =>
      matchesSearchTokens(item.searchText, searchTokens),
    ).map((item) => item.id);
  }, [isSearching, searchTokens]);

  const matchingThemes = useMemo(() => {
    if (!isSearching) return [] as AppThemeSpec[];
    return APP_THEMES.filter((t) => {
      const searchable = [
        'theme themes palette appearance color contrast',
        t.mode === 'light' ? 'light mode' : 'dark mode',
        t.id,
        t.name,
        t.description,
        t.mode,
        t.searchText,
      ].join(' ');
      return matchesSearchTokens(searchable, searchTokens);
    });
  }, [isSearching, searchTokens]);

  const matchingAshraeProfiles = useMemo(() => {
    if (!isSearching) return [] as AshraeVelocityLimitSpec[];
    return ASHRAE_VELOCITY_PROFILES.filter((spec) =>
      matchesSearchTokens(buildAshraeSearchText(spec), searchTokens),
    );
  }, [isSearching, searchTokens]);

  const matchingPumpIds = useMemo(() => {
    if (!isSearching) return [] as PumpSettingId[];
    return PUMP_SETTING_SEARCH_META.filter((item) =>
      matchesSearchTokens(item.searchText, searchTokens),
    ).map((item) => item.id);
  }, [isSearching, searchTokens]);

  const matchingValveKvIds = useMemo(() => {
    if (!isSearching) return [] as ValveKvSettingId[];
    return VALVE_KV_SEARCH_META.filter((item) =>
      matchesSearchTokens(item.searchText, searchTokens),
    ).map((item) => item.id);
  }, [isSearching, searchTokens]);

  const matchingShortcuts = useMemo(() => {
    if (!isSearching) return [] as ShortcutActionMeta[];
    return SHORTCUT_ACTIONS.filter((action) => {
      const binding = config.bindings[action.id];
      const defaultBinding = DEFAULT_SHORTCUT_BINDINGS[action.id];
      const description = CLEAN_SHORTCUT_DESCRIPTIONS[action.id] ?? action.description;
      const bindingTextPc = formatShortcutBinding(binding, false);
      const bindingTextMac = formatShortcutBinding(binding, true);
      const defaultTextPc = formatShortcutBinding(defaultBinding, false);
      const isModified = !bindingsEqual(binding, defaultBinding);
      const conflicts = findShortcutConflicts(config.bindings, action.id, binding);
      const searchable = [
        'Keyboard Shortcut Hotkey Keybind',
        action.id,
        action.label,
        description,
        action.category,
        bindingTextPc,
        bindingTextPc.replace(/\+/g, ' '),
        bindingTextMac,
        defaultTextPc,
        defaultTextPc.replace(/\+/g, ' '),
        binding.key,
        isModified ? 'custom modified' : 'default',
        conflicts.length > 0 ? 'conflict' : '',
      ].join(' ');
      return matchesSearchTokens(searchable, searchTokens);
    });
  }, [isSearching, searchTokens, config.bindings]);

  if (!isOpen) return null;

  const {
    theme,
    unitSystem,
    siFlowUnit,
    siPressureUnit,
    customViscosityUnit,
    pumpSettings,
  } = state;

  const actionLabelById = Object.fromEntries(
    SHORTCUT_ACTIONS.map((a) => [a.id, a.label]),
  ) as Record<ShortcutActionId, string>;

  const lightThemes = APP_THEMES.filter((t) => t.mode === 'light');
  const darkThemes = APP_THEMES.filter((t) => t.mode === 'dark');

  const generalMatchCount = matchingGeneralIds.length;
  const themesMatchCount = matchingThemes.length;
  const limitsMatchCount = matchingAshraeProfiles.length + matchingPumpIds.length;
  const valveKvMatchCount = matchingValveKvIds.length;
  const shortcutsMatchCount = matchingShortcuts.length;
  const totalMatchCount =
    generalMatchCount +
    themesMatchCount +
    limitsMatchCount +
    valveKvMatchCount +
    shortcutsMatchCount;

  const tabs: {
    id: SettingsTabId;
    label: string;
    icon: typeof SlidersHorizontal;
    matchCount: number;
  }[] = [
    { id: 'general', label: 'General', icon: SlidersHorizontal, matchCount: generalMatchCount },
    { id: 'themes', label: 'Themes', icon: Palette, matchCount: themesMatchCount },
    { id: 'limits', label: 'ASHRAE Limit & Pump', icon: Gauge, matchCount: limitsMatchCount },
    { id: 'valveKv', label: 'Valve Kv', icon: Wrench, matchCount: valveKvMatchCount },
    { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: Keyboard, matchCount: shortcutsMatchCount },
  ];

  const clearSearch = () => {
    setSearchQuery('');
    searchInputRef.current?.focus();
  };

  const renderThemeCard = (t: AppThemeSpec) => {
    const selected = theme === t.id;
    return (
      <button
        key={t.id}
        type="button"
        onClick={() => dispatch({ type: 'SET_THEME', theme: t.id })}
        aria-pressed={selected}
        className={`group flex cursor-pointer flex-col gap-2.5 rounded-2xl border p-3 text-left transition ${
          selected
            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent-ring)]'
            : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] hover:border-[color-mix(in_srgb,var(--color-foreground)_22%,transparent)]'
        }`}
      >
        <div className="flex w-full items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-xs font-semibold text-[var(--color-foreground)]">
                {t.name}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1" aria-hidden="true">
                {t.swatches.map((swatch, idx) => (
                  <span
                    key={`${t.id}-swatch-${idx}`}
                    className="h-2.5 w-2.5 rounded-full border border-black/15 dark:border-white/20"
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </span>
            </div>
            <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--color-muted)]">
              {t.description}
            </p>
          </div>
          {selected && (
            <span
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full shadow-2xs"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-on-primary)',
              }}
            >
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
          )}
        </div>

        {/* Miniature UI Preview Card */}
        <div
          className="w-full overflow-hidden rounded-xl"
          style={{
            backgroundColor: t.previewBg,
            border: `1px solid color-mix(in srgb, ${t.previewText} 14%, transparent)`,
          }}
        >
          {/* Colored Top Header Bar */}
          <div
            className="flex items-center justify-between gap-1.5 px-2 py-1.5"
            style={{
              background: t.previewHeaderBg,
              color: t.previewHeaderFg,
              borderBottom: `1px solid color-mix(in srgb, ${t.previewHeaderFg} 16%, transparent)`,
            }}
          >
            <div className="flex items-center gap-1">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: t.previewHeaderFg, opacity: 0.92 }}
              />
              <span
                className="h-1.5 w-7 rounded-full"
                style={{ backgroundColor: t.previewHeaderFg, opacity: 0.9 }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span
                className="h-1.5 w-3 rounded-full"
                style={{ backgroundColor: t.previewHeaderFg, opacity: 0.35 }}
              />
              <span
                className="h-1.5 w-3.5 rounded-full"
                style={{ backgroundColor: t.previewHeaderFg, opacity: 0.6 }}
              />
              <span
                className="h-2 w-4 rounded-full"
                style={{ backgroundColor: t.previewAccent2 }}
              />
            </div>
          </div>

          {/* Miniature Workspace Body */}
          <div className="p-2">
            <div className="mb-1.5 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                <span
                  className="h-1.5 w-6 rounded-full"
                  style={{ backgroundColor: t.previewAccent }}
                />
                <span
                  className="h-1.5 w-10 rounded-full"
                  style={{ backgroundColor: t.previewText, opacity: 0.26 }}
                />
              </div>
              <span
                className="h-1.5 w-3 rounded-full"
                style={{ backgroundColor: t.previewAccent2 }}
              />
            </div>
            <div className="grid grid-cols-3 gap-1">
              <div
                className="flex h-5 items-center rounded-md px-1.5"
                style={{
                  backgroundColor: t.previewSurface,
                  border: `1px solid color-mix(in srgb, ${t.previewText} 12%, transparent)`,
                }}
              >
                <span
                  className="h-1.5 w-6 rounded-full"
                  style={{ backgroundColor: t.previewText, opacity: 0.62 }}
                />
              </div>
              <div
                className="flex h-5 items-center rounded-md px-1.5"
                style={{
                  backgroundColor: t.previewSurface,
                  border: `1px solid color-mix(in srgb, ${t.previewText} 12%, transparent)`,
                }}
              >
                <span
                  className="h-1.5 w-5 rounded-full"
                  style={{ backgroundColor: t.previewAccent2, opacity: 0.95 }}
                />
              </div>
              <div
                className="flex h-5 items-center justify-center rounded-md px-1.5"
                style={{
                  backgroundColor: `color-mix(in srgb, ${t.previewAccent} 18%, ${t.previewSurface})`,
                  border: `1px solid color-mix(in srgb, ${t.previewAccent} 45%, transparent)`,
                }}
              >
                <span
                  className="h-1.5 w-5 rounded-full"
                  style={{ backgroundColor: t.previewAccent }}
                />
              </div>
            </div>
          </div>
        </div>
      </button>
    );
  };

  const renderUnitSystemSetting = () => (
    <div key="unitSystem">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
        Unit System
      </h3>
      <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* SI Card */}
        <div
          onClick={() => dispatch({ type: 'SET_UNIT_SYSTEM', unitSystem: 'SI' })}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              dispatch({ type: 'SET_UNIT_SYSTEM', unitSystem: 'SI' });
            }
          }}
          className={`cursor-pointer rounded-2xl border p-3.5 transition ${
            unitSystem === 'SI'
              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent-ring)]'
              : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] hover:border-[color-mix(in_srgb,var(--color-foreground)_20%,transparent)]'
          }`}
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-[var(--color-foreground)]">
                SI Metric
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                DN, m, m/s, {siPressureUnit}, Pa/m, kW
              </div>
            </div>
            {unitSystem === 'SI' && (
              <span
                className="flex h-5 w-5 items-center justify-center rounded-full"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-on-primary)',
                }}
              >
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
            )}
          </div>

          {/* SI Flow Unit Toggle */}
          <div
            className="mt-3 flex items-center justify-between border-t border-[var(--color-border)] pt-2.5"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="text-[11px] font-medium text-[var(--color-muted)]">
              Flow Unit
            </span>
            <SegmentedControl
              size="sm"
              ariaLabel="SI Flow Unit"
              value={siFlowUnit}
              onChange={(unit) => {
                dispatch({ type: 'SET_UNIT_SYSTEM', unitSystem: 'SI' });
                dispatch({ type: 'SET_SI_FLOW_UNIT', siFlowUnit: unit });
              }}
              options={[
                { value: 'L/s', label: 'L/s' },
                { value: 'm3/h', label: 'm³/h' },
              ]}
            />
          </div>

          {/* SI Pressure Unit Toggle */}
          <div
            className="mt-2 flex items-center justify-between border-t border-[var(--color-border)] pt-2"
            onClick={(event) => event.stopPropagation()}
          >
            <span className="text-[11px] font-medium text-[var(--color-muted)]">
              Pressure Unit
            </span>
            <SegmentedControl
              size="sm"
              ariaLabel="SI Pressure Unit"
              value={siPressureUnit}
              onChange={(unit) => {
                dispatch({ type: 'SET_UNIT_SYSTEM', unitSystem: 'SI' });
                dispatch({ type: 'SET_SI_PRESSURE_UNIT', siPressureUnit: unit });
              }}
              options={[
                { value: 'kPa', label: 'kPa' },
                { value: 'bar', label: 'bar' },
              ]}
            />
          </div>
        </div>

        {/* US Card */}
        <button
          type="button"
          onClick={() => dispatch({ type: 'SET_UNIT_SYSTEM', unitSystem: 'US' })}
          className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition ${
            unitSystem === 'US'
              ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-2 ring-[var(--accent-ring)]'
              : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] hover:border-[color-mix(in_srgb,var(--color-foreground)_20%,transparent)]'
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-[var(--color-foreground)]">
                US Customary (GPM)
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                in, ft, ft/s, psi, ft/100 ft, HP
              </div>
            </div>
            {unitSystem === 'US' && (
              <span
                className="flex h-5 w-5 items-center justify-center rounded-full"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-on-primary)',
                }}
              >
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
            )}
          </div>
          <div className="mt-3 border-t border-[var(--color-border)] pt-2.5 text-[11px] text-[var(--color-muted)]">
            Instant unit conversion with zero rounding drift.
          </div>
        </button>
      </div>
    </div>
  );

  const renderViscosityUnitSetting = () => (
    <div
      key="viscosityUnit"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-3"
    >
      <div>
        <div className="text-xs font-semibold text-[var(--color-foreground)]">
          Custom Fluid Viscosity Unit
        </div>
        <div className="text-[11px] text-[var(--color-muted)]">
          Unit used when entering custom dynamic viscosity (1 cP = 0.001 Pa·s).
        </div>
      </div>
      <SegmentedControl
        size="sm"
        ariaLabel="Custom Fluid Viscosity Unit"
        value={customViscosityUnit}
        onChange={(unit) =>
          dispatch({
            type: 'SET_CUSTOM_VISCOSITY_UNIT',
            customViscosityUnit: unit,
          })
        }
        options={[
          { value: 'cP', label: 'cP' },
          { value: 'Pa·s', label: 'Pa·s' },
        ]}
      />
    </div>
  );

  const renderLinkQuantitySetting = () => (
    <div
      key="linkQuantity"
      className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-3"
    >
      <div>
        <div className="text-xs font-semibold text-[var(--color-foreground)]">
          Link Parent/Child Quantity
        </div>
        <div className="text-[11px] text-[var(--color-muted)]">
          Multiply linked child quantity by its parent pipe quantity. OFF: Pipe x2 + Linked Fitting
          x2 = 2. ON: Pipe x2 + Linked Fitting x2 = 4.
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={state.linkParentChildQuantity}
        aria-label="Link Parent/Child Quantity"
        onClick={() =>
          dispatch({
            type: 'SET_LINK_PARENT_CHILD_QUANTITY',
            enabled: !state.linkParentChildQuantity,
          })
        }
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition ${
          state.linkParentChildQuantity
            ? 'bg-[var(--accent-primary)]'
            : 'bg-[color-mix(in_srgb,var(--color-foreground)_18%,transparent)]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full shadow-xs transition ${
            state.linkParentChildQuantity
              ? 'translate-x-6 bg-[var(--accent-on-primary)]'
              : 'translate-x-1 bg-white'
          }`}
        />
      </button>
    </div>
  );

  const renderAutoSizeNewPipesSetting = () => {
    const enabled = Boolean(state.autoSizeNewPipes);
    return (
      <div
        key="autoSizeNewPipes"
        className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-3"
      >
        <div>
          <div className="text-xs font-semibold text-[var(--color-foreground)]">
            Auto-Size New Pipes
          </div>
          <div className="text-[11px] text-[var(--color-muted)]">
            Automatically pick the smallest commercial pipe size meeting active velocity and
            friction limits when adding a new pipe row.
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Auto-Size New Pipes"
          onClick={() =>
            dispatch({
              type: 'SET_AUTO_SIZE_NEW_PIPES',
              enabled: !enabled,
            })
          }
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition ${
            enabled
              ? 'bg-[var(--accent-primary)]'
              : 'bg-[color-mix(in_srgb,var(--color-foreground)_18%,transparent)]'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full shadow-xs transition ${
              enabled
                ? 'translate-x-6 bg-[var(--accent-on-primary)]'
                : 'translate-x-1 bg-white'
            }`}
          />
        </button>
      </div>
    );
  };

  const renderAutosaveSetting = () => {
    const formattedLastSaved = lastSavedAt
      ? new Date(lastSavedAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      : null;

    const statusLine = savedFileName
      ? formattedLastSaved
        ? `Linked file: ${savedFileName} · Last saved at ${formattedLastSaved}`
        : `Linked file: ${savedFileName}`
      : 'Save your project once (File -> Save) to enable automatic file saving.';

    return (
      <div
        key="autosave"
        className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-3.5"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[var(--color-foreground)]">
              Autosave
            </div>
            <div className="text-[11px] text-[var(--color-muted)]">
              Automatically save dirty changes back to your linked .headflow project file.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autosavePrefs.enabled}
            aria-label="Autosave"
            onClick={() =>
              setAutosavePrefs((prev) => ({
                ...prev,
                enabled: !prev.enabled,
              }))
            }
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition ${
              autosavePrefs.enabled
                ? 'bg-[var(--accent-primary)]'
                : 'bg-[color-mix(in_srgb,var(--color-foreground)_18%,transparent)]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full shadow-xs transition ${
                autosavePrefs.enabled
                  ? 'translate-x-6 bg-[var(--accent-on-primary)]'
                  : 'translate-x-1 bg-white'
              }`}
            />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--color-border)] pt-3">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-[var(--color-muted)]">
              Interval
            </span>
            <div className="flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] px-2.5 py-1 focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--accent-ring)]">
              <NumericInput
                value={autosavePrefs.intervalMinutes}
                onChange={(val) =>
                  setAutosavePrefs((prev) => ({
                    ...prev,
                    intervalMinutes: Math.min(60, Math.max(1, Math.round(val))),
                  }))
                }
                min={1}
                max={60}
                integerOnly
                disabled={!autosavePrefs.enabled}
                ariaLabel="Autosave interval in minutes"
                className="eng-num w-10 bg-transparent text-right text-xs font-bold text-[var(--color-foreground)] focus:outline-none"
              />
              <span className="ml-1 text-[11px] font-medium text-[var(--color-muted)]">
                min
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {AUTOSAVE_INTERVAL_CHIPS.map((minutes) => {
              const active = autosavePrefs.intervalMinutes === minutes;
              return (
                <button
                  key={minutes}
                  type="button"
                  disabled={!autosavePrefs.enabled}
                  onClick={() =>
                    setAutosavePrefs((prev) => ({
                      ...prev,
                      intervalMinutes: minutes,
                    }))
                  }
                  className={`eng-num cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    active
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--color-border)] bg-[var(--color-input-bg)] text-[var(--color-muted)] hover:border-[var(--accent-border)] hover:text-[var(--color-foreground)]'
                  }`}
                >
                  {minutes}m
                </button>
              );
            })}
          </div>
        </div>

        <p className="border-t border-[var(--color-border)] pt-2.5 text-[11px] text-[var(--color-muted)]">
          {statusLine}
        </p>
      </div>
    );
  };

  const renderGeneralSettingById = (id: GeneralSettingId) => {
    switch (id) {
      case 'unitSystem':
        return renderUnitSystemSetting();
      case 'viscosityUnit':
        return renderViscosityUnitSetting();
      case 'linkQuantity':
        return renderLinkQuantitySetting();
      case 'autoSizeNewPipes':
        return renderAutoSizeNewPipesSetting();
      case 'autosave':
        return renderAutosaveSetting();
    }
  };

  const activeKvCatalog: KvCatalogConfig = state.kvCatalog ?? DEFAULT_KV_CATALOG_CONFIG;
  const activePreset = activeKvCatalog.preset ?? 'CRANE';
  const activeOverrides = activeKvCatalog.overrides ?? {};
  const overrideCount = Object.values(activeOverrides).filter(Boolean).length;

  const updateKvCatalog = (next: KvCatalogConfig) => {
    dispatch({ type: 'SET_KV_CATALOG', kvCatalog: next });
  };

  const renderValveKvGlobalPreset = () => (
    <div
      key="valveKvGlobalPreset"
      className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-[var(--color-foreground)]">
            Global Manufacturer Preset
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
            Select the primary valve and strainer Kv catalog used when sizing fittings. Categories
            or pipe sizes not published by the selected manufacturer automatically fall back to
            Crane Fluid Systems.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor="kv-global-preset-select">
          Global Manufacturer Preset
        </label>
        <select
          id="kv-global-preset-select"
          value={activePreset}
          onChange={(event) => {
            const nextPreset = event.target.value as KvManufacturerId;
            updateKvCatalog({
              preset: nextPreset,
              overrides: { ...activeOverrides },
            });
          }}
          className="apple-input min-w-[260px] flex-1 cursor-pointer px-3 py-2 text-xs font-semibold text-[var(--color-foreground)]"
        >
          {KV_MANUFACTURERS.map((mfr) => (
            <option key={mfr.id} value={mfr.id}>
              {mfr.id === 'CRANE' ? 'Crane Fluid Systems (Default)' : mfr.name}
            </option>
          ))}
        </select>

        {overrideCount > 0 && (
          <button
            type="button"
            onClick={() => updateKvCatalog({ preset: activePreset, overrides: {} })}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-[11px] font-semibold text-[var(--color-foreground)] transition hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)]"
          >
            <RotateCcw className="h-3 w-3" />
            Clear Overrides ({overrideCount})
          </button>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-[var(--color-muted)]">
        {KV_MANUFACTURER_MAP[activePreset].notes}
      </p>
    </div>
  );

  const renderValveKvOverrideRow = (cat: (typeof KV_VALVE_CATEGORIES)[number]) => {
    const overrideMfr = activeOverrides[cat.id];
    const effectiveMfr: KvManufacturerId = overrideMfr ?? activePreset;
    const hasDirect = Boolean(KV_MANUFACTURER_MAP[effectiveMfr].seriesByCategory[cat.id]);
    const craneHas = Boolean(KV_MANUFACTURER_MAP.CRANE.seriesByCategory[cat.id]);
    const seriesLabel = KV_MANUFACTURER_MAP[effectiveMfr].seriesByCategory[cat.id];

    return (
      <div
        key={cat.id}
        className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[var(--color-foreground)]">
              {cat.label}
            </span>
            {hasDirect ? (
              <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                {KV_MANUFACTURER_MAP[effectiveMfr].name}
                {seriesLabel ? ` · ${seriesLabel}` : ''}
              </span>
            ) : (
              <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                {craneHas
                  ? 'Crane fallback (Crane Fluid Systems)'
                  : 'Crane fallback (TP-410 K = 3 * f_T)'}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">{cat.description}</p>
        </div>

        <select
          aria-label={`Override manufacturer for ${cat.label}`}
          value={overrideMfr ?? '__GLOBAL__'}
          onChange={(event) => {
            const val = event.target.value;
            const nextOverrides: Partial<Record<KvValveCategory, KvManufacturerId>> = {
              ...activeOverrides,
            };
            if (val === '__GLOBAL__') {
              delete nextOverrides[cat.id];
            } else {
              nextOverrides[cat.id] = val as KvManufacturerId;
            }
            updateKvCatalog({
              preset: activePreset,
              overrides: nextOverrides,
            });
          }}
          className="apple-input w-full cursor-pointer px-2.5 py-1.5 text-xs font-medium text-[var(--color-foreground)] sm:w-56 sm:shrink-0"
        >
          <option value="__GLOBAL__">
            Follow Global Preset ({KV_MANUFACTURER_MAP[activePreset].name})
          </option>
          {KV_MANUFACTURERS.map((mfr) => (
            <option key={mfr.id} value={mfr.id}>
              {mfr.id === 'CRANE' ? 'Crane Fluid Systems (Default)' : mfr.name}
            </option>
          ))}
        </select>
      </div>
    );
  };

  const renderValveKvOverrides = (forceExpanded = false) => {
    const isExpanded = forceExpanded || kvOverridesOpen;
    return (
      <div
        key="valveKvOverrides"
        className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]"
      >
        <button
          type="button"
          onClick={() => setKvOverridesOpen((prev) => !prev)}
          aria-expanded={isExpanded}
          className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_3%,transparent)]"
        >
          <div className="flex items-center gap-2">
            {isExpanded ? (
              <ChevronDown className="h-4 w-4 text-[var(--color-muted)]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[var(--color-muted)]" />
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[var(--color-foreground)]">
                  Per-Valve Type Overrides
                </span>
                {overrideCount > 0 && (
                  <span className="theme-accent-pill eng-num rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                    {overrideCount} active
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--color-muted)]">
                Override individual valve or strainer categories independently of the global preset.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-[var(--color-muted)]">
            {isExpanded ? 'Hide' : 'Show'}
          </span>
        </button>

        {isExpanded && (
          <div className="divide-y divide-[var(--color-border)] border-t border-[var(--color-border)]">
            {KV_VALVE_CATEGORIES.map((cat) => renderValveKvOverrideRow(cat))}
          </div>
        )}
      </div>
    );
  };

  const renderValveKvPreviewTables = (forceExpanded = false) => {
    const isExpanded = forceExpanded || kvPreviewOpen;
    return (
      <div
        key="valveKvPreviewTables"
        className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-4"
      >
        <button
          type="button"
          onClick={() => setKvPreviewOpen((prev) => !prev)}
          aria-expanded={isExpanded}
          className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-2">
            {isExpanded ? (
              <ChevronDown className="h-4 w-4 text-[var(--color-muted)]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[var(--color-muted)]" />
            )}
            <div>
              <div className="text-xs font-semibold text-[var(--color-foreground)]">
                Preview Kv Tables
              </div>
              <p className="text-[11px] text-[var(--color-muted)]">
                Inspect tabulated Kv and equivalent Cv values across all 7 manufacturers.
              </p>
            </div>
          </div>
          <span className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-foreground)]">
            {isExpanded ? 'Collapse Tables' : 'Expand Tables'}
          </span>
        </button>

        {isExpanded && (
          <div className="pt-1">
            <KvTableViewer kvCatalog={activeKvCatalog} />
          </div>
        )}

        <div className="flex items-start gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-[11px] leading-relaxed text-[var(--color-foreground)]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
          <p>{KV_CATALOG_DISCLAIMER}</p>
        </div>
      </div>
    );
  };

  const renderValveKvSettingById = (id: ValveKvSettingId) => {
    switch (id) {
      case 'globalPreset':
        return renderValveKvGlobalPreset();
      case 'overrides':
        return renderValveKvOverrides(true);
      case 'previewTables':
        return renderValveKvPreviewTables(true);
    }
  };

  const renderAshraeProfileButton = (spec: AshraeVelocityLimitSpec) => {
    const selected = pumpSettings.ashraeVelocityProfile === spec.profile;
    const maxVelLabel =
      unitSystem === 'SI'
        ? `${spec.maxVelocityMs.toFixed(1)} m/s`
        : `${spec.maxVelocityFts.toFixed(1)} ft/s`;
    return (
      <button
        key={spec.profile}
        type="button"
        onClick={() =>
          dispatch({
            type: 'UPDATE_PUMP_SETTINGS',
            patch: {
              ashraeVelocityProfile: spec.profile as AshraeVelocityProfile,
            },
          })
        }
        className={`flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition ${
          selected
            ? 'bg-[var(--accent-soft)]'
            : 'hover:bg-[color-mix(in_srgb,var(--color-foreground)_3%,transparent)]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
              selected
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                : 'border-[color-mix(in_srgb,var(--color-foreground)_24%,transparent)]'
            }`}
          >
            {selected && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
          </span>
          <span className="truncate text-xs font-semibold text-[var(--color-foreground)]">
            {spec.shortLabel}
          </span>
        </div>
        <span className="eng-num theme-accent-pill shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-semibold">
          &le; {maxVelLabel}
        </span>
      </button>
    );
  };

  const renderAutoSizeFrictionLimitControl = () => {
    const customPaPerM = pumpSettings.autoSizeMaxFrictionPaPerM;
    const isCustom = typeof customPaPerM === 'number' && Number.isFinite(customPaPerM) && customPaPerM > 0;
    const effectivePaPerM = isCustom ? customPaPerM : ASHRAE_MAX_FRICTION_RATE_PA_PER_M;
    const rateUnit = frictionRateUnitLabel(unitSystem);
    const displayValue = frictionRateToDisplay(effectivePaPerM, summary.fluid.densityKgM3, unitSystem);
    const minDisplay = frictionRateToDisplay(25, summary.fluid.densityKgM3, unitSystem);
    const maxDisplay = frictionRateToDisplay(2000, summary.fluid.densityKgM3, unitSystem);
    const presets = [
      {
        label: unitSystem === 'SI' ? '250 Pa/m (Economy)' : '2.5 ft/100 ft (Economy)',
        paPerM: ASHRAE_RECOMMENDED_FRICTION_RANGE.typicalPaPerM,
        isDefault: false,
      },
      {
        label: unitSystem === 'SI' ? '400 Pa/m (Default)' : '4.0 ft/100 ft (Default)',
        paPerM: ASHRAE_MAX_FRICTION_RATE_PA_PER_M,
        isDefault: true,
      },
    ];

    return (
      <div
        key="autoSizeFrictionLimit"
        className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3.5 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--color-foreground)]">
                Auto-Size Friction Limit
              </span>
              {isCustom && (
                <span className="theme-accent-pill rounded-md px-1.5 py-0.5 text-[10px] font-semibold">
                  Custom
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
              Maximum friction loss rate used when auto-sizing pipes &gt;{' '}
              {unitSystem === 'SI' ? 'DN 50' : '2"'}. Pipes &le;{' '}
              {unitSystem === 'SI' ? 'DN 50' : '2"'} always enforce{' '}
              {unitSystem === 'SI' ? '1.2 m/s' : '4.0 ft/s'}.
            </p>
          </div>
          {isCustom && (
            <button
              type="button"
              onClick={() =>
                dispatch({
                  type: 'UPDATE_PUMP_SETTINGS',
                  patch: { autoSizeMaxFrictionPaPerM: null },
                })
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--color-foreground)] transition hover:border-[var(--accent-border)] hover:text-[var(--accent-primary)]"
              title="Reset to 400 Pa/m (4.0 ft/100 ft) default"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] px-2.5 py-1.5 focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--accent-ring)]">
            <NumericInput
              value={displayValue}
              onChange={(value) => {
                const nextPaPerM = frictionRateFromDisplay(
                  value,
                  summary.fluid.densityKgM3,
                  unitSystem,
                );
                if (!Number.isFinite(nextPaPerM) || nextPaPerM <= 0) return;
                const isDefaultVal = Math.abs(nextPaPerM - ASHRAE_MAX_FRICTION_RATE_PA_PER_M) < 0.5;
                dispatch({
                  type: 'UPDATE_PUMP_SETTINGS',
                  patch: {
                    autoSizeMaxFrictionPaPerM: isDefaultVal ? null : Math.round(nextPaPerM * 10) / 10,
                  },
                });
              }}
              min={minDisplay}
              max={maxDisplay}
              decimals={unitSystem === 'SI' ? 0 : 2}
              ariaLabel={`Auto-Size Friction Limit (${rateUnit})`}
              className="eng-num w-20 bg-transparent text-right text-xs font-bold text-[var(--color-foreground)] focus:outline-none"
            />
            <span className="ml-1.5 text-[11px] font-medium text-[var(--color-muted)]">
              {rateUnit}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {presets.map((preset) => {
              const active = preset.isDefault
                ? !isCustom || Math.abs(effectivePaPerM - preset.paPerM) < 0.5
                : isCustom && Math.abs(effectivePaPerM - preset.paPerM) < 0.5;
              return (
                <button
                  key={preset.paPerM}
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'UPDATE_PUMP_SETTINGS',
                      patch: {
                        autoSizeMaxFrictionPaPerM: preset.isDefault ? null : preset.paPerM,
                      },
                    })
                  }
                  className={`eng-num cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--color-border)] bg-[var(--color-input-bg)] text-[var(--color-muted)] hover:border-[var(--accent-border)] hover:text-[var(--color-foreground)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderSafetyFactorControl = () => (
    <label
      key="safetyFactor"
      className="block rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3"
    >
      <span className="block text-[11px] font-semibold text-[var(--color-muted)]">
        Safety Factor
      </span>
      <div className="mt-1.5 flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] px-2.5 py-1.5 focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--accent-ring)]">
        <NumericInput
          value={pumpSettings.safetyFactorPct}
          onChange={(value) =>
            dispatch({
              type: 'UPDATE_PUMP_SETTINGS',
              patch: { safetyFactorPct: value },
            })
          }
          min={0}
          max={100}
          decimals={1}
          ariaLabel="Safety Factor Percentage"
          className="w-full bg-transparent text-right text-xs font-bold text-[var(--color-foreground)] focus:outline-none"
        />
        <span className="ml-1.5 text-xs font-medium text-[var(--color-muted)]">%</span>
      </div>
    </label>
  );

  const renderPumpEfficiencyControl = () => (
    <label
      key="pumpEfficiency"
      className="block rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3"
    >
      <span className="block text-[11px] font-semibold text-[var(--color-muted)]">
        Pump Efficiency
      </span>
      <div className="mt-1.5 flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] px-2.5 py-1.5 focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--accent-ring)]">
        <NumericInput
          value={pumpSettings.pumpEfficiencyPct}
          onChange={(value) =>
            dispatch({
              type: 'UPDATE_PUMP_SETTINGS',
              patch: { pumpEfficiencyPct: value },
            })
          }
          min={1}
          max={100}
          decimals={1}
          ariaLabel="Pump Efficiency Percentage"
          className="w-full bg-transparent text-right text-xs font-bold text-[var(--color-foreground)] focus:outline-none"
        />
        <span className="ml-1.5 text-xs font-medium text-[var(--color-muted)]">%</span>
      </div>
    </label>
  );

  const renderMotorEfficiencyControl = () => (
    <label
      key="motorEfficiency"
      className="block rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3"
    >
      <span className="block text-[11px] font-semibold text-[var(--color-muted)]">
        Motor Efficiency
      </span>
      <div className="mt-1.5 flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] px-2.5 py-1.5 focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--accent-ring)]">
        <NumericInput
          value={pumpSettings.motorEfficiencyPct}
          onChange={(value) =>
            dispatch({
              type: 'UPDATE_PUMP_SETTINGS',
              patch: { motorEfficiencyPct: value },
            })
          }
          min={1}
          max={100}
          decimals={1}
          disabled={!pumpSettings.includeMotorPower}
          ariaLabel="Motor Efficiency Percentage"
          className="w-full bg-transparent text-right text-xs font-bold text-[var(--color-foreground)] focus:outline-none disabled:opacity-45"
        />
        <span className="ml-1.5 text-xs font-medium text-[var(--color-muted)]">%</span>
      </div>
    </label>
  );

  const renderIncludeMotorPowerControl = () => (
    <div
      key="includeMotorPower"
      className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-3"
    >
      <div>
        <div className="text-xs font-semibold text-[var(--color-foreground)]">
          Include Motor Input Power
        </div>
        <div className="text-[11px] text-[var(--color-muted)]">
          Calculate electrical motor input power alongside hydraulic and shaft power.
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={pumpSettings.includeMotorPower}
        onClick={() =>
          dispatch({
            type: 'UPDATE_PUMP_SETTINGS',
            patch: { includeMotorPower: !pumpSettings.includeMotorPower },
          })
        }
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition ${
          pumpSettings.includeMotorPower
            ? 'bg-[var(--accent-primary)]'
            : 'bg-[color-mix(in_srgb,var(--color-foreground)_18%,transparent)]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full shadow-xs transition ${
            pumpSettings.includeMotorPower
              ? 'translate-x-6 bg-[var(--accent-on-primary)]'
              : 'translate-x-1 bg-white'
          }`}
        />
      </button>
    </div>
  );

  const renderPumpNumericControlById = (id: Exclude<PumpSettingId, 'includeMotorPower'>) => {
    switch (id) {
      case 'safetyFactor':
        return renderSafetyFactorControl();
      case 'pumpEfficiency':
        return renderPumpEfficiencyControl();
      case 'motorEfficiency':
        return renderMotorEfficiencyControl();
    }
  };

  const renderShortcutRow = (action: ShortcutActionMeta, showCategoryBadge = false) => {
    const binding = config.bindings[action.id];
    const isRec = recordingAction === action.id;
    const isModified = !bindingsEqual(binding, DEFAULT_SHORTCUT_BINDINGS[action.id]);
    const conflicts = findShortcutConflicts(config.bindings, action.id, binding);
    const browserWarn = getBrowserReservedWarning(binding);
    const description = CLEAN_SHORTCUT_DESCRIPTIONS[action.id] ?? action.description;

    return (
      <div key={action.id} className="px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--color-foreground)]">
                {action.label}
              </span>
              {showCategoryBadge && (
                <span className="rounded-md bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-muted)]">
                  {action.category}
                </span>
              )}
              {isModified && (
                <span className="theme-accent-pill rounded-md px-1.5 py-0.5 text-[10px] font-semibold">
                  Custom
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--color-muted)]">{description}</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isRec ? (
              <span className="theme-accent-pill inline-flex animate-pulse items-center rounded-lg px-2.5 py-1 text-[11px] font-semibold">
                Press keys... (Esc to cancel)
              </span>
            ) : (
              <KeyCap binding={binding} isMac={isMac} className="px-2 py-1 text-xs" />
            )}

            <button
              type="button"
              onClick={() => setRecordingAction(isRec ? null : action.id)}
              className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                isRec
                  ? 'border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-foreground)_8%,transparent)] text-[var(--color-foreground)]'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-foreground)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]'
              }`}
            >
              {isRec ? 'Cancel' : 'Record'}
            </button>

            {isModified && (
              <button
                type="button"
                onClick={() => resetBinding(action.id)}
                title="Reset to default shortcut"
                className="cursor-pointer rounded-lg p-1 text-[var(--color-muted)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] hover:text-[var(--color-foreground)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {conflicts.length > 0 && (
          <div className="mt-1.5 flex items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              Conflict: shares key combination with{' '}
              <span className="font-semibold">
                {conflicts.map((id) => actionLabelById[id]).join(', ')}
              </span>
              .
            </span>
          </div>
        )}

        {browserWarn.isReserved && (
          <div className="mt-1.5 flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>
              {browserWarn.reason} Consider{' '}
              <span className="font-mono font-semibold">Alt+{binding.key}</span> or{' '}
              <span className="font-mono font-semibold">Ctrl+Shift+{binding.key}</span>.
            </span>
          </div>
        )}
      </div>
    );
  };

  const matchingPumpNumericIds = matchingPumpIds.filter(
    (id): id is 'safetyFactor' | 'pumpEfficiency' | 'motorEfficiency' =>
      id !== 'includeMotorPower' && id !== 'autoSizeFrictionLimit',
  );
  const matchesAutoSizeFrictionLimit = matchingPumpIds.includes('autoSizeFrictionLimit');
  const matchesIncludeMotorPower = matchingPumpIds.includes('includeMotorPower');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-md dark:bg-black/65"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !recordingAction) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="apple-sheet animate-apple-sheet-in flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-[24px]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="theme-accent-pill flex h-8 w-8 items-center justify-center rounded-[10px]">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="settings-modal-title"
                className="text-sm font-semibold tracking-[-0.01em] text-[var(--color-foreground)]"
              >
                Settings
              </h2>
              <p className="text-[11px] text-[var(--color-muted)]">
                Themes, unit system, autosave, hydraulic limits, valve Kv catalog, and shortcuts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="cursor-pointer rounded-full p-1.5 text-[var(--color-muted)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] hover:text-[var(--color-foreground)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search & Segmented Pill Tab Strip */}
        <div className="space-y-2.5 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-3">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--color-muted)]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(event) => {
                setRecordingAction(null);
                setSearchQuery(event.target.value);
              }}
              placeholder="Search settings, themes, units, autosave, valve Kv, limits, shortcuts..."
              aria-label="Search settings"
              className="apple-input w-full py-2 pr-9 pl-9 text-xs font-medium placeholder:text-[var(--color-muted)]"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                title="Clear search (Esc)"
                className="absolute right-2 cursor-pointer rounded-full px-1.5 py-0.5 text-sm font-semibold leading-none text-[var(--color-muted)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] hover:text-[var(--color-foreground)]"
              >
                ×
              </button>
            )}
          </div>

          {/* Apple macOS Segmented Pill Tab Switcher */}
          <div className="flex items-center justify-center overflow-x-auto">
            <div
              role="tablist"
              aria-label="Settings sections"
              className="inline-flex w-full min-w-max items-center rounded-[12px] border border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)] p-0.5"
            >
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = !isSearching && activeTab === tab.id;
                const isDimmed = isSearching && tab.matchCount === 0;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setRecordingAction(null);
                      setActiveTab(tab.id);
                      if (isSearching) {
                        setSearchQuery('');
                      }
                    }}
                    className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium tracking-[-0.01em] whitespace-nowrap transition-all duration-150 ${
                      isActive
                        ? 'bg-[var(--color-surface)] text-[var(--color-foreground)] shadow-[0_1px_3px_rgba(0,0,0,0.10),0_1px_1px_rgba(0,0,0,0.06)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)]'
                        : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                    } ${isDimmed ? 'opacity-55 hover:opacity-100' : ''}`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                    {isSearching && (
                      <span
                        className={`inline-flex min-w-[1.25rem] shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                          tab.matchCount > 0
                            ? 'theme-accent-pill'
                            : 'bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] text-[var(--color-muted)]'
                        }`}
                      >
                        {tab.matchCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Tab Content or Unified Search Results */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {isSearching ? (
            totalMatchCount === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-6 py-12 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--color-foreground)_6%,transparent)] text-[var(--color-muted)]">
                  <Search className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-[var(--color-foreground)]">
                  No settings match &ldquo;{trimmedQuery}&rdquo;
                </p>
                <p className="mt-1 max-w-sm text-xs text-[var(--color-muted)]">
                  Try searching for theme, ocean, SI, GPM, autosave, Kv, Danfoss, Herz, ASHRAE
                  velocity, safety factor, or keyboard shortcuts.
                </p>
                <button
                  type="button"
                  onClick={clearSearch}
                  className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--color-foreground)] shadow-2xs transition hover:bg-[var(--color-surface-elevated)]"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-center justify-between text-[11px] text-[var(--color-muted)]">
                  <span>
                    Showing{' '}
                    <span className="eng-num font-semibold text-[var(--color-foreground)]">
                      {totalMatchCount}
                    </span>{' '}
                    matching {totalMatchCount === 1 ? 'setting' : 'settings'} across tabs
                  </span>
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="theme-accent-text cursor-pointer font-semibold hover:underline"
                  >
                    Clear search
                  </button>
                </div>

                {/* General Matches */}
                {generalMatchCount > 0 && (
                  <section className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-1.5">
                      <SlidersHorizontal className="theme-accent-text h-3.5 w-3.5" />
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-foreground)]">
                        General
                      </h3>
                      <span className="theme-accent-pill eng-num rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                        {generalMatchCount}
                      </span>
                    </div>
                    <div className="space-y-5">
                      {matchingGeneralIds.map((id) => renderGeneralSettingById(id))}
                    </div>
                  </section>
                )}

                {/* Themes Matches */}
                {themesMatchCount > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-1.5">
                      <Palette className="theme-accent-text h-3.5 w-3.5" />
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-foreground)]">
                        Themes
                      </h3>
                      <span className="theme-accent-pill eng-num rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                        {themesMatchCount}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {matchingThemes.map(renderThemeCard)}
                    </div>
                  </section>
                )}

                {/* ASHRAE Limit & Pump Matches */}
                {limitsMatchCount > 0 && (
                  <section className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-1.5">
                      <Gauge className="theme-accent-text h-3.5 w-3.5" />
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-foreground)]">
                        ASHRAE Limit &amp; Pump
                      </h3>
                      <span className="theme-accent-pill eng-num rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                        {limitsMatchCount}
                      </span>
                    </div>

                    {matchingAshraeProfiles.length > 0 && (
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                            ASHRAE Limit
                          </h4>
                          <span className="text-[11px] text-[var(--color-muted)]">
                            Small pipes (&le; {unitSystem === 'SI' ? 'DN 50' : '2"'}) capped at{' '}
                            <span className="eng-num font-semibold text-[var(--color-foreground)]">
                              {unitSystem === 'SI' ? '1.2 m/s' : '4.0 ft/s'}
                            </span>
                          </span>
                        </div>
                        <div className="mt-2.5 divide-y divide-[var(--color-border)] overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
                          {matchingAshraeProfiles.map(renderAshraeProfileButton)}
                        </div>
                      </div>
                    )}

                    {matchesAutoSizeFrictionLimit && renderAutoSizeFrictionLimitControl()}

                    {matchingPumpIds.some((id) => id !== 'autoSizeFrictionLimit') && (
                      <div>
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                          Pump Design &amp; Power Basis
                        </h4>
                        {matchingPumpNumericIds.length > 0 && (
                          <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                            {matchingPumpNumericIds.map((id) => renderPumpNumericControlById(id))}
                          </div>
                        )}
                        {matchesIncludeMotorPower && renderIncludeMotorPowerControl()}
                      </div>
                    )}
                  </section>
                )}

                {/* Valve Kv Matches */}
                {valveKvMatchCount > 0 && (
                  <section className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-1.5">
                      <Wrench className="theme-accent-text h-3.5 w-3.5" />
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-foreground)]">
                        Valve Kv
                      </h3>
                      <span className="theme-accent-pill eng-num rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                        {valveKvMatchCount}
                      </span>
                    </div>
                    <div className="space-y-4">
                      {matchingValveKvIds.map((id) => renderValveKvSettingById(id))}
                    </div>
                  </section>
                )}

                {/* Keyboard Shortcut Matches */}
                {shortcutsMatchCount > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-1.5">
                      <Keyboard className="theme-accent-text h-3.5 w-3.5" />
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-foreground)]">
                        Keyboard Shortcuts
                      </h3>
                      <span className="theme-accent-pill eng-num rounded-full px-1.5 py-0.5 text-[10px] font-bold">
                        {shortcutsMatchCount}
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--color-border)] rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
                      {matchingShortcuts.map((action) => renderShortcutRow(action, true))}
                    </div>
                  </section>
                )}
              </div>
            )
          ) : (
            <>
              {/* TAB 1: GENERAL */}
              {activeTab === 'general' && (
                <div className="space-y-6">
                  {renderUnitSystemSetting()}
                  {renderViscosityUnitSetting()}
                  {renderLinkQuantitySetting()}
                  {renderAutoSizeNewPipesSetting()}
                  {renderAutosaveSetting()}
                </div>
              )}

              {/* TAB 2: THEMES */}
              {activeTab === 'themes' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                      Light Themes
                    </h3>
                    <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {lightThemes.map(renderThemeCard)}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                      Dark Themes
                    </h3>
                    <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {darkThemes.map(renderThemeCard)}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: ASHRAE LIMIT & PUMP */}
              {activeTab === 'limits' && (
                <div className="space-y-6">
                  {/* ASHRAE Velocity Limit Profile */}
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                        ASHRAE Limit
                      </h3>
                      <span className="text-[11px] text-[var(--color-muted)]">
                        Small pipes (&le; {unitSystem === 'SI' ? 'DN 50' : '2"'}) capped at{' '}
                        <span className="eng-num font-semibold text-[var(--color-foreground)]">
                          {unitSystem === 'SI' ? '1.2 m/s' : '4.0 ft/s'}
                        </span>
                      </span>
                    </div>

                    <div className="mt-2.5 divide-y divide-[var(--color-border)] overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
                      {ASHRAE_VELOCITY_PROFILES.map(renderAshraeProfileButton)}
                    </div>
                  </div>

                  {/* Auto-Size Friction Limit */}
                  <div>
                    <h3 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                      Pipe Auto-Sizing
                    </h3>
                    {renderAutoSizeFrictionLimitControl()}
                  </div>

                  {/* Pump Margin & Efficiencies */}
                  <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                      Pump Design &amp; Power Basis
                    </h3>
                    <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {renderSafetyFactorControl()}
                      {renderPumpEfficiencyControl()}
                      {renderMotorEfficiencyControl()}
                    </div>

                    {renderIncludeMotorPowerControl()}
                  </div>
                </div>
              )}

              {/* TAB 4: VALVE KV */}
              {activeTab === 'valveKv' && (
                <div className="space-y-4">
                  {renderValveKvGlobalPreset()}
                  {renderValveKvOverrides(false)}
                  {renderValveKvPreviewTables(false)}
                </div>
              )}

              {/* TAB 5: KEYBOARD SHORTCUTS */}
              {activeTab === 'shortcuts' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-[11px] text-[var(--color-foreground)]">
                    <span className="theme-accent-text font-semibold">
                      Browser Note:
                    </span>{' '}
                    Click <span className="font-semibold">Record</span> and press your preferred key
                    combination. Prefer <span className="font-mono font-semibold">Alt+Key</span> or{' '}
                    <span className="font-mono font-semibold">Ctrl+Shift+Key</span> to avoid
                    browser-reserved chords such as <span className="font-mono">Ctrl+N</span>,{' '}
                    <span className="font-mono">Ctrl+T</span>, or{' '}
                    <span className="font-mono">Ctrl+W</span>.
                  </div>

                  {CATEGORIES.map((category) => {
                    const items = SHORTCUT_ACTIONS.filter((a) => a.category === category);
                    if (items.length === 0) return null;

                    return (
                      <div key={category}>
                        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                          {category}
                        </h3>
                        <div className="divide-y divide-[var(--color-border)] rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
                          {items.map((action) => renderShortcutRow(action))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3">
          <div>
            {!isSearching && activeTab === 'shortcuts' && (
              <button
                type="button"
                onClick={resetAllBindings}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-foreground)] transition hover:bg-[color-mix(in_srgb,var(--color-foreground)_5%,transparent)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset All Defaults
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="theme-accent-btn cursor-pointer rounded-xl px-4 py-1.5 text-xs font-semibold transition active:brightness-95"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
