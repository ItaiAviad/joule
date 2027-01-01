import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  NUTRIENT_SECTION_ORDER,
  TRACKABLE_NUTRIENTS,
} from '@/core/nutrientsCatalog';
import { haptics } from '@/core/haptics';
import { useOnSheetClosed } from '@/hooks/useOnSheetClosed';
import type { NutrientProfile } from '@/types/nutrition';

interface NutrientDetailsDropdownProps {
  nutrients: NutrientProfile;
  /** It closes again together with its sheet */
  sheetOpen: boolean;
}

export function NutrientDetailsDropdown({ nutrients, sheetOpen }: NutrientDetailsDropdownProps) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useOnSheetClosed(sheetOpen, () => {
    setOpen(false);
    setShowAll(false);
  });

  const nonZeroCount = TRACKABLE_NUTRIENTS.filter((n) => {
    const v = nutrients[n.key];
    return typeof v === 'number' && v > 0;
  }).length;

  const effectiveShowAll = showAll || nonZeroCount === 0;

  return (
    <div className="glass-tile rounded-2xl">
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            haptics.tap();
            setOpen((v) => !v);
          }}
          aria-expanded={open}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left active:scale-[0.99]"
        >
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-zinc-200">Nutrients</span>
            {nonZeroCount > 0 && (
              <span className="tabular rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[0.7rem] font-medium text-zinc-400">
                {nonZeroCount}
              </span>
            )}
          </div>
          <ChevronDown
            className={`h-4 w-4 text-zinc-400 transition-transform duration-150 ${
              open ? 'rotate-180 text-white' : ''
            }`}
          />
        </button>
        {/* Shares the title row, so it costs no space of its own */}
        {open && nonZeroCount > 0 && nonZeroCount < TRACKABLE_NUTRIENTS.length && (
          <button
            type="button"
            aria-pressed={showAll}
            onClick={() => {
              haptics.tap();
              setShowAll((v) => !v);
            }}
            className={`absolute top-1/2 right-10 -translate-y-1/2 rounded-lg px-2.5 py-1 text-[0.74rem] font-medium ${
              showAll ? 'glass-pill-violet' : 'glass-btn text-zinc-300'
            }`}
          >
            Show all
          </button>
        )}
      </div>

      {open && (
        <div className="space-y-3 px-3.5 pb-3.5">
          {NUTRIENT_SECTION_ORDER.map((section) => {
            const items = TRACKABLE_NUTRIENTS.filter((n) => {
              if (n.section !== section) return false;
              if (effectiveShowAll) return true;
              const v = nutrients[n.key];
              return typeof v === 'number' && v > 0;
            });
            if (items.length === 0) return null;

            return (
              <div key={section} className="space-y-1">
                <div className="section-label">
                  {section}
                </div>
                <div className="divide-y divide-white/[0.04] rounded-xl bg-white/[0.03] px-3">
                  {items.map((n) => {
                    const raw = nutrients[n.key];
                    const hasVal = typeof raw === 'number';
                    return (
                      <div
                        key={n.key}
                        className="flex items-center justify-between py-1.5 text-xs"
                      >
                        <span className="text-zinc-300">{n.label}</span>
                        <span
                          className={`tabular font-medium ${
                            hasVal && raw > 0 ? 'text-white' : 'text-zinc-600'
                          }`}
                        >
                          {hasVal ? `${raw} ${n.unit}` : '—'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
