import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { selectInputSilently } from '@/components/ui/inputSelect';
import { nutrientTint } from '@/components/ui/MacroTiles';
import { APP_CONFIG } from '@/config/app';
import { TRACKABLE_NUTRIENTS, type TrackableNutrientKey } from '@/core/nutrientsCatalog';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';

interface TargetsSheetProps {
  open: boolean;
  onClose: () => void;
}

const MACROS = [
  { key: 'protein', label: 'Protein', kcalPerGram: 4 },
  { key: 'carbs', label: 'Carbs', kcalPerGram: 4 },
  { key: 'fat', label: 'Fat', kcalPerGram: 9 },
] as const;

/** Shown before the user opens the full list */
const COMMON: TrackableNutrientKey[] = ['fiber', 'sugar', 'saturatedFat', 'sodium', 'potassium'];

interface TargetTileProps {
  nutrient: 'calories' | (typeof MACROS)[number]['key'];
  label: string;
  unit: string;
  value: number;
  /** Large number, for calories */
  large?: boolean;
  /** Muted text beside the label */
  note?: string;
  children?: ReactNode;
  onChange: (value: number) => void;
}

/** The same glossy tile as the day totals, with a number to edit. A tap anywhere on it starts editing. */
function TargetTile({
  nutrient,
  label,
  unit,
  value,
  large = false,
  note,
  children,
  onChange,
}: TargetTileProps) {
  return (
    <label
      className={`${nutrientTint(nutrient)} block min-w-0 cursor-text rounded-2xl -outline-offset-1 outline-white/30 focus-within:outline-1 ${
        large ? 'p-4' : 'p-3'
      }`}
    >
      <span className="flex items-baseline justify-between gap-1 text-[0.74rem] leading-none font-semibold">
        <span style={{ color: APP_CONFIG.theme.accents[nutrient] }}>{label}</span>
        {note && <span className="tabular font-normal text-zinc-400">{note}</span>}
      </span>
      <span className="mt-2 flex items-baseline gap-1">
        <input
          type="number"
          inputMode="numeric"
          aria-label={`${label} target`}
          value={value || ''}
          placeholder="0"
          onFocus={(e) => selectInputSilently(e.currentTarget)}
          onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
          className={`tabular w-full min-w-0 bg-transparent leading-tight font-semibold text-white outline-none placeholder:text-zinc-500 ${
            large ? 'text-[1.75rem]' : 'text-xl'
          }`}
        />
        <span className="shrink-0 text-[0.76rem] text-zinc-400">{unit}</span>
      </span>
      {children}
    </label>
  );
}

export function TargetsSheet({ open, onClose }: TargetsSheetProps) {
  const { targets, updateTargets } = useAppStore();
  const [showAll, setShowAll] = useState(false);
  const { accents } = APP_CONFIG.theme;

  /** 0 clears a target: fiber then has none, the others go back to the reference */
  const setOther = (key: TrackableNutrientKey, value: number) => {
    if (key === 'fiber') return void updateTargets({ ...targets, fiber: value || undefined });
    const other = { ...targets.other, [key]: value };
    if (!value) delete other[key];
    void updateTargets({ ...targets, other });
  };

  const macroKcal = (t: typeof targets) => MACROS.reduce((sum, m) => sum + t[m.key] * m.kcalPerGram, 0);
  const total = macroKcal(targets);
  const autoKcal = Math.round(total);
  const isManualKcal = targets.calories !== autoKcal;
  const share = (m: (typeof MACROS)[number]) =>
    total > 0 ? ((targets[m.key] * m.kcalPerGram) / total) * 100 : 0;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      size="tall"
      keepMounted
      footer={
        <SubmitButton
          label="Done"
          onClick={() => {
            haptics.tap();
            onClose();
            }}
        />
      }
    >
      <div className="space-y-2 pb-2">
        {/* Calories follow the macros until the user types another number */}
        <div className="relative">
          <TargetTile
            nutrient="calories"
            label="Calories"
            unit="kcal"
            large
            value={targets.calories}
            onChange={(calories) => void updateTargets({ ...targets, calories })}
          >
            {/* Share of calories from each macro */}
            <span className="mt-2.5 flex h-2 gap-0.5 overflow-hidden rounded-full bg-white/10">
              {MACROS.map((m) => (
                <span key={m.key} style={{ width: `${share(m)}%`, backgroundColor: accents[m.key] }} />
              ))}
            </span>
          </TargetTile>
          {isManualKcal && (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                void updateTargets({ ...targets, calories: autoKcal });
              }}
              aria-label="Use calories from macros"
              className="glass-btn tabular absolute top-2.5 right-2.5 h-8 rounded-xl px-2.5 text-[0.76rem] font-medium text-zinc-200 active:scale-95"
            >
              Use {autoKcal.toLocaleString()}
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {MACROS.map((m) => (
            <TargetTile
              key={m.key}
              nutrient={m.key}
              label={m.label}
              unit="g"
              note={`${Math.round(share(m))}%`}
              value={targets[m.key]}
              onChange={(grams) => {
                const next = { ...targets, [m.key]: grams };
                void updateTargets({ ...next, calories: Math.round(macroKcal(next)) });
              }}
            />
          ))}
        </div>

        {/* Other nutrients: small and neutral, so calories and macros stay first */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          {TRACKABLE_NUTRIENTS.filter(
            (n) => showAll || COMMON.includes(n.key) || targets.other?.[n.key] != null
          ).map((n) => (
            <label
              key={n.key}
              className="glass-tile block min-w-0 cursor-text rounded-xl px-3 py-2.5 -outline-offset-1 outline-white/30 focus-within:outline-1"
            >
              <span
                className="block truncate text-[0.7rem] leading-none font-medium text-zinc-400"
                style={n.key === 'fiber' ? { color: accents.fiber } : undefined}
              >
                {n.shortLabel}
              </span>
              <span className="mt-1.5 flex items-baseline gap-1">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  aria-label={`${n.label} target`}
                  value={(n.key === 'fiber' ? targets.fiber : targets.other?.[n.key]) || ''}
                  placeholder={n.reference ? String(n.reference) : '–'}
                  onFocus={(e) => selectInputSilently(e.currentTarget)}
                  onChange={(e) => setOther(n.key, Math.max(0, Number(e.target.value) || 0))}
                  className="tabular w-full min-w-0 bg-transparent text-sm leading-tight font-semibold text-white outline-none placeholder:font-medium placeholder:text-zinc-500"
                />
                <span className="shrink-0 text-[0.66rem] text-zinc-500">{n.unit}</span>
              </span>
            </label>
          ))}
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setShowAll((v) => !v);
            }}
            aria-expanded={showAll}
            className="glass-btn flex min-h-[3.2rem] items-center justify-center gap-1 rounded-xl text-xs font-medium text-zinc-300 active:scale-95"
          >
            {showAll ? 'Less' : 'More'}
            <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-150 ${showAll ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
