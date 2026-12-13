import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Droplets,
  Gauge,
  GitBranch,
  Map as MapIcon,
  Ruler,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEFAULT_KV_CATALOG_CONFIG,
  type KvCatalogConfig,
  type StandardsDrawerTab,
  type UnitSystem,
} from '../../types';
import { STANDARD_REFERENCE_MAP } from '../../data';
import { PipeTableViewer } from './PipeTableViewer';
import { WaterTableViewer } from './WaterTableViewer';
import { EquationsReference } from './EquationsReference';
import { KvTableViewer } from './KvTableViewer';
import { WhereUsedMap } from './WhereUsedMap';

export interface StandardsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: StandardsDrawerTab;
  highlightRefId?: string;
  activeReferenceIds?: string[];
  unitSystem: UnitSystem;
  kvCatalog?: KvCatalogConfig;
}

interface DrawerTabMeta {
  id: StandardsDrawerTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DRAWER_TABS: readonly DrawerTabMeta[] = [
  { id: 'PIPE_DIMENSIONS', label: 'Pipe Dimensions', shortLabel: 'Pipe Tables', icon: Ruler },
  { id: 'FLUID_PROPERTIES', label: 'Fluid Properties', shortLabel: 'Water Table', icon: Droplets },
  { id: 'FRICTION_LIMITS', label: 'Friction & Limits', shortLabel: 'Friction / ASHRAE', icon: Gauge },
  { id: 'FITTINGS_K', label: 'Fittings & K-Factors', shortLabel: 'Crane K-Factors', icon: GitBranch },
  { id: 'EQUIPMENT_PUMP', label: 'Equipment, Cv/Kv & Power', shortLabel: 'Cv/Kv & Power', icon: Wrench },
  { id: 'WHERE_USED', label: 'Where Used Map', shortLabel: 'Where Used', icon: MapIcon },
];

export const StandardsDrawer: React.FC<StandardsDrawerProps> = ({
  isOpen,
  onClose,
  initialTab = 'PIPE_DIMENSIONS',
  highlightRefId,
  activeReferenceIds = [],
  unitSystem,
  kvCatalog = DEFAULT_KV_CATALOG_CONFIG,
}) => {
  const [activeTab, setActiveTab] = useState<StandardsDrawerTab>(initialTab);
  const [activeHighlight, setActiveHighlight] = useState<string | undefined>(highlightRefId);

  // Sync tab & highlighted reference whenever opened or deep-linked
  useEffect(() => {
    if (!isOpen) return;
    if (highlightRefId && STANDARD_REFERENCE_MAP[highlightRefId] && !initialTab) {
      setActiveTab(STANDARD_REFERENCE_MAP[highlightRefId].drawerTab);
    } else {
      setActiveTab(initialTab);
    }
    setActiveHighlight(highlightRefId);
  }, [isOpen, initialTab, highlightRefId]);

  // Scroll highlighted reference card into view
  useEffect(() => {
    if (!isOpen || !activeHighlight) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`ref-${activeHighlight}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [isOpen, activeTab, activeHighlight]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleNavigateFromMap = (tab: StandardsDrawerTab, refId: string) => {
    setActiveTab(tab);
    setActiveHighlight(refId);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-md dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="standards-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="apple-sheet animate-apple-sheet-in flex h-[86vh] max-h-[820px] w-full max-w-5xl flex-col overflow-hidden rounded-[24px] text-[var(--color-foreground)]">
        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="standards-drawer-title"
                className="truncate text-base font-semibold tracking-[-0.015em] text-[var(--color-foreground)]"
              >
                Standards &amp; Engineering References
              </h2>
              <p className="truncate text-xs text-[var(--color-muted)]">
                ASME B36.10M / B36.19M | ASHRAE Ch. 1, 3, 22, 44 | Crane TP-410 | IEC 60534 / ISA-75.01 | IAPWS
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {activeReferenceIds.length > 0 && (
              <span className="eng-num hidden items-center rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 sm:inline-flex dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                {activeReferenceIds.length} Active in Calc
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-full p-1.5 text-[var(--color-muted)] transition-colors hover:bg-[var(--color-foreground)]/[0.06] hover:text-[var(--color-foreground)]"
              aria-label="Close standards drawer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* 6-Tab Apple Segmented Pill Navigation Strip */}
        <div className="shrink-0 overflow-x-auto border-b border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-2.5">
          <div
            role="tablist"
            aria-label="Engineering Reference Sections"
            className="inline-flex items-center gap-0.5 rounded-[12px] border border-[var(--color-border)] bg-[var(--color-background)] p-0.5"
          >
            {DRAWER_TABS.map((tab) => {
              const Icon = tab.icon;
              const isCurrent = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setActiveHighlight(undefined);
                  }}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium tracking-[-0.01em] whitespace-nowrap transition-all duration-150 ${
                    isCurrent
                      ? 'bg-[var(--color-surface-elevated)] text-[var(--color-foreground)] shadow-[0_1px_3px_rgba(0,0,0,0.10),0_1px_1px_rgba(0,0,0,0.06)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)]'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-foreground)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Tab Content */}
        <div className="flex-1 overflow-y-auto bg-[var(--color-background)]/75 p-5">
          {activeTab === 'PIPE_DIMENSIONS' && (
            <PipeTableViewer
              unitSystem={unitSystem}
              highlightRefId={activeHighlight}
              activeReferenceIds={activeReferenceIds}
            />
          )}
          {activeTab === 'FLUID_PROPERTIES' && (
            <WaterTableViewer
              unitSystem={unitSystem}
              highlightRefId={activeHighlight}
              activeReferenceIds={activeReferenceIds}
            />
          )}
          {(activeTab === 'FRICTION_LIMITS' || activeTab === 'FITTINGS_K') && (
            <EquationsReference
              tab={activeTab}
              unitSystem={unitSystem}
              highlightRefId={activeHighlight}
              activeReferenceIds={activeReferenceIds}
            />
          )}
          {activeTab === 'EQUIPMENT_PUMP' && (
            <div className="space-y-4">
              <EquationsReference
                tab="EQUIPMENT_PUMP"
                unitSystem={unitSystem}
                highlightRefId={activeHighlight}
                activeReferenceIds={activeReferenceIds}
              />
              <KvTableViewer kvCatalog={kvCatalog} />
            </div>
          )}
          {activeTab === 'WHERE_USED' && (
            <WhereUsedMap
              activeReferenceIds={activeReferenceIds}
              highlightRefId={activeHighlight}
              onNavigateTab={handleNavigateFromMap}
            />
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-3">
          <span className="text-[11px] text-[var(--color-muted)]">
            {activeReferenceIds.length > 0 ? (
              <span>
                <span className="eng-num font-semibold text-[var(--color-foreground)]">
                  {activeReferenceIds.length}
                </span>{' '}
                active standard{activeReferenceIds.length === 1 ? '' : 's'} in current calculation
              </span>
            ) : (
              'ASME, ASHRAE, Crane TP-410, IEC 60534, IAPWS'
            )}
          </span>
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
};
