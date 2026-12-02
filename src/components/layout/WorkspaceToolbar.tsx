import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Box,
  ChevronDown,
  Droplets,
  Layers,
  Minus,
  Plus,
  SeparatorHorizontal,
  Wrench,
} from 'lucide-react';
import { DEFAULT_ITEM_COLORS, type PipeMaterialId } from '../../types';
import {
  DEFAULT_CHW_TEMP_C,
  MAX_WATER_TEMP_C,
  MIN_WATER_TEMP_C,
  PIPE_MATERIALS,
  formatShortcutBinding,
  getItemColorTokens,
  normalizePipeMaterialId,
} from '../../data';
import {
  densityFromDisplay,
  densityToDisplay,
  tempFromDisplay,
  tempToDisplay,
  viscosityFromDisplay,
  viscosityToDisplay,
} from '../../engine';
import { useProject, useShortcuts } from '../../state';
import { KeyCap, NumericInput } from '../common';
import { SegmentedControl } from '../ui';

export interface WorkspaceToolbarProps {
  onAddPipe: () => void;
  onAddFitting: () => void;
  onAddEquipment: () => void;
  onAddRiser: () => void;
  onAddDivider: () => void;
  onOpenHookupKit: () => void;
}

const TOOLBAR_TEMP_CHIPS_C = [5, 7, 12, 20] as const;

export function WorkspaceToolbar({
  onAddPipe,
  onAddFitting,
  onAddEquipment,
  onAddRiser,
  onAddDivider,
  onOpenHookupKit,
}: WorkspaceToolbarProps) {
  const { state, dispatch } = useProject();
  const { config, isMac } = useShortcuts();
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [addMenuAlign, setAddMenuAlign] = useState<'left' | 'right'>('left');
  const addMenuRef = useRef<HTMLDivElement | null>(null);

  const { fluid, unitSystem, customViscosityUnit, defaultMaterialId } = state;
  const itemColors = state.itemColors ?? DEFAULT_ITEM_COLORS;
  const pipeColor = getItemColorTokens(itemColors.pipe);
  const equipmentColor = getItemColorTokens(itemColors.equipment);
  const fittingColor = getItemColorTokens(itemColors.fitting);
  const isPureWater = fluid.mode === 'PURE_WATER';

  const tempDisplay = isPureWater ? tempToDisplay(fluid.temperatureC, unitSystem) : null;
  const tempMin = tempToDisplay(MIN_WATER_TEMP_C, unitSystem);
  const tempMax = tempToDisplay(MAX_WATER_TEMP_C, unitSystem);
  const tempUnit = unitSystem === 'SI' ? '°C' : '°F';
  const densityUnit = unitSystem === 'SI' ? 'kg/m³' : 'lb/ft³';

  const syncAddMenuAlignment = () => {
    const el = addMenuRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const MENU_WIDTH_PX = 224;
    const EDGE_PAD_PX = 12;
    if (rect.left + MENU_WIDTH_PX <= window.innerWidth - EDGE_PAD_PX) {
      setAddMenuAlign('left');
    } else if (rect.right - MENU_WIDTH_PX >= EDGE_PAD_PX) {
      setAddMenuAlign('right');
    } else {
      setAddMenuAlign('left');
    }
  };

  useEffect(() => {
    if (!addMenuOpen) return;

    syncAddMenuAlignment();

    const handleMouseDown = (event: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(event.target as Node)) {
        setAddMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAddMenuOpen(false);
      }
    };

    const handleResize = () => {
      syncAddMenuAlignment();
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [addMenuOpen]);

  const tip = (actionId: keyof typeof config.bindings, label: string) =>
    `${label} (${formatShortcutBinding(config.bindings[actionId], isMac)})`;

  return (
    <section
      aria-label="Workspace Toolbar"
      className="relative z-10 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur-xl backdrop-saturate-180 shadow-[0_2px_10px_rgba(0,0,0,0.05)]"
    >
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2.5 px-3 py-2 sm:px-5">
        {/* Left: Fluid & Pipe Material Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Fluid Mode Toggle */}
          <div className="inline-flex items-center gap-1.5">
            <Droplets className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
            <SegmentedControl<'PURE_WATER' | 'CUSTOM'>
              size="sm"
              ariaLabel="Fluid Mode"
              value={fluid.mode}
              onChange={(mode) => {
                if (mode === 'PURE_WATER') {
                  dispatch({
                    type: 'SET_FLUID',
                    fluid: {
                      mode: 'PURE_WATER',
                      temperatureC:
                        fluid.mode === 'PURE_WATER' ? fluid.temperatureC : DEFAULT_CHW_TEMP_C,
                    },
                  });
                } else {
                  dispatch({
                    type: 'SET_FLUID',
                    fluid:
                      fluid.mode === 'CUSTOM'
                        ? fluid
                        : {
                            mode: 'CUSTOM',
                            name: 'Custom Fluid',
                            densityKgM3: 1044.0,
                            dynamicViscosityPaS: 0.0034,
                          },
                  });
                }
              }}
              options={[
                { value: 'PURE_WATER', label: 'Water' },
                { value: 'CUSTOM', label: 'Custom' },
              ]}
            />
          </div>

          {/* Fluid Parameters */}
          {isPureWater ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] px-2.5 py-1 text-xs shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--accent-ring)]">
                <NumericInput
                  value={tempDisplay}
                  onChange={(value) => {
                    const tempC = tempFromDisplay(value, unitSystem);
                    dispatch({
                      type: 'SET_FLUID',
                      fluid: {
                        mode: 'PURE_WATER',
                        temperatureC: Math.min(MAX_WATER_TEMP_C, Math.max(MIN_WATER_TEMP_C, tempC)),
                      },
                    });
                  }}
                  min={tempMin}
                  max={tempMax}
                  decimals={1}
                  ariaLabel="Water Temperature"
                  className="eng-num w-11 bg-transparent text-right text-xs font-semibold text-[var(--color-foreground)] focus:outline-none"
                />
                <span className="ml-1 text-[11px] font-medium text-[var(--color-muted)]">
                  {tempUnit}
                </span>
              </div>

              <div className="inline-flex items-center gap-1">
                {TOOLBAR_TEMP_CHIPS_C.map((chipC) => {
                  const active = Math.abs(fluid.temperatureC - chipC) < 0.05;
                  const chipLabel =
                    unitSystem === 'SI'
                      ? `${chipC}°`
                      : `${tempToDisplay(chipC, 'US').toFixed(chipC === 7 || chipC === 12 ? 1 : 0)}°F`;
                  return (
                    <button
                      key={chipC}
                      type="button"
                      onClick={() =>
                        dispatch({
                          type: 'SET_FLUID',
                          fluid: { mode: 'PURE_WATER', temperatureC: chipC },
                        })
                      }
                      className={`eng-num rounded-full border px-2 py-0.5 text-[11px] font-medium transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${
                        active
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold'
                          : 'border-[var(--color-border)] bg-[var(--color-input-bg)] text-[var(--color-muted)] hover:border-[var(--accent-border)] hover:bg-[var(--color-surface)] hover:text-[var(--color-foreground)]'
                      }`}
                    >
                      {chipLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] px-2.5 py-1 text-xs shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--accent-ring)]">
                <span className="mr-1 text-[11px] font-medium text-[var(--color-muted)]">
                  ρ
                </span>
                <NumericInput
                  value={densityToDisplay(fluid.densityKgM3, unitSystem)}
                  onChange={(value) => {
                    const kgM3 = densityFromDisplay(value, unitSystem);
                    if (kgM3 > 0) {
                      dispatch({
                        type: 'SET_FLUID',
                        fluid: { ...fluid, densityKgM3: kgM3 },
                      });
                    }
                  }}
                  min={0.001}
                  decimals={unitSystem === 'SI' ? 2 : 3}
                  ariaLabel="Fluid Density"
                  className="eng-num w-16 bg-transparent text-right text-xs font-semibold text-[var(--color-foreground)] focus:outline-none"
                />
                <span className="ml-1 text-[11px] text-[var(--color-muted)]">
                  {densityUnit}
                </span>
              </div>

              <div className="inline-flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] px-2.5 py-1 text-xs shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--accent-ring)]">
                <span className="mr-1 text-[11px] font-medium text-[var(--color-muted)]">
                  μ
                </span>
                <NumericInput
                  value={viscosityToDisplay(fluid.dynamicViscosityPaS, customViscosityUnit)}
                  onChange={(value) => {
                    const paS = viscosityFromDisplay(value, customViscosityUnit);
                    if (paS > 0) {
                      dispatch({
                        type: 'SET_FLUID',
                        fluid: { ...fluid, dynamicViscosityPaS: paS },
                      });
                    }
                  }}
                  min={0.000001}
                  decimals={customViscosityUnit === 'cP' ? 4 : 6}
                  ariaLabel="Fluid Dynamic Viscosity"
                  className="eng-num w-16 bg-transparent text-right text-xs font-semibold text-[var(--color-foreground)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    dispatch({
                      type: 'SET_CUSTOM_VISCOSITY_UNIT',
                      customViscosityUnit: customViscosityUnit === 'cP' ? 'Pa·s' : 'cP',
                    })
                  }
                  title="Switch viscosity unit (cP / Pa·s)"
                  className="ml-1 rounded-md px-1 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
                >
                  {customViscosityUnit}
                </button>
              </div>
            </div>
          )}

          <div className="hidden h-5 w-px bg-[var(--color-border)] sm:block" />

          {/* Pipe Material Selector */}
          <label className="inline-flex items-center gap-1.5 text-xs">
            <span className="hidden text-[11px] font-medium text-[var(--color-muted)] md:inline">
              Pipe
            </span>
            <select
              aria-label="Default Pipe Material"
              value={normalizePipeMaterialId(defaultMaterialId)}
              onChange={(event) =>
                dispatch({
                  type: 'SET_DEFAULT_MATERIAL',
                  materialId: event.target.value as PipeMaterialId,
                })
              }
              className="rounded-xl border border-[var(--color-border)] bg-[var(--color-input-bg)] px-2.5 py-1 text-xs font-medium text-[var(--color-foreground)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-[var(--accent-border)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)] cursor-pointer"
            >
              {PIPE_MATERIALS.map((mat) => (
                <option key={mat.id} value={mat.id} className="bg-[var(--color-surface)] text-[var(--color-foreground)]">
                  {mat.shortLabel}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Right: Primary + Add Dropdown & Quick Action Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* + Add Dropdown */}
          <div className="relative" ref={addMenuRef}>
            <button
              type="button"
              onClick={() => {
                if (!addMenuOpen) syncAddMenuAlignment();
                setAddMenuOpen((prev) => !prev);
              }}
              aria-expanded={addMenuOpen}
              aria-haspopup="menu"
              className="theme-accent-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition active:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
              <span>Add</span>
              <ChevronDown
                className={`h-3.5 w-3.5 opacity-85 transition-transform ${
                  addMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {addMenuOpen && (
              <div
                role="menu"
                className={`apple-sheet animate-apple-sheet-in absolute ${
                  addMenuAlign === 'right' ? 'right-0' : 'left-0'
                } top-full z-50 mt-1.5 w-56 max-w-[calc(100vw-1.5rem)] rounded-2xl p-1.5 shadow-2xl`}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAddMenuOpen(false);
                    onAddPipe();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-[var(--color-foreground)]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${pipeColor.pillBadge}`}
                  >
                    <Minus className="h-3.5 w-3.5" strokeWidth={3} />
                  </span>
                  <span className="flex-1 text-xs font-semibold text-[var(--color-foreground)]">
                    Pipe
                  </span>
                  <KeyCap binding={config.bindings.addPipe} isMac={isMac} />
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAddMenuOpen(false);
                    onAddEquipment();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-[var(--color-foreground)]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${equipmentColor.pillBadge}`}
                  >
                    <Box className="h-3.5 w-3.5" />
                  </span>
                  <span className="flex-1 text-xs font-semibold text-[var(--color-foreground)]">
                    Equipment
                  </span>
                  <KeyCap binding={config.bindings.addEquipment} isMac={isMac} />
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAddMenuOpen(false);
                    onAddFitting();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-[var(--color-foreground)]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${fittingColor.pillBadge}`}
                  >
                    <Wrench className="h-3.5 w-3.5" />
                  </span>
                  <span className="flex-1 text-xs font-semibold text-[var(--color-foreground)]">
                    Fittings
                  </span>
                  <KeyCap binding={config.bindings.addFitting} isMac={isMac} />
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onAddRiser}
            title={tip('addRiser', 'Add Floor-by-Floor Riser')}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/85 px-2.5 py-1.5 text-xs font-medium text-[var(--color-foreground)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-[var(--accent-border)] hover:bg-[var(--color-surface)] hover:text-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
          >
            <ArrowUpDown className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>+ Riser</span>
          </button>

          <button
            type="button"
            onClick={onAddDivider}
            title={tip('addDivider', 'Add Section Divider')}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/85 px-2.5 py-1.5 text-xs font-medium text-[var(--color-foreground)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-[var(--accent-border)] hover:bg-[var(--color-surface)] hover:text-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
          >
            <SeparatorHorizontal className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
            <span>+ Divider</span>
          </button>

          <button
            type="button"
            onClick={onOpenHookupKit}
            title="Insert Equipment Hookup Kit"
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/85 px-2.5 py-1.5 text-xs font-medium text-[var(--color-foreground)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-[var(--accent-border)] hover:bg-[var(--color-surface)] hover:text-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] cursor-pointer"
          >
            <Layers className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>+ Hookup Kit</span>
          </button>
        </div>
      </div>
    </section>
  );
}
