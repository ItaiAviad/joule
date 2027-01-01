import { useRef } from 'react';
import { APP_CONFIG } from '@/config/app';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Formula, type FormulaPart } from '@/components/ui/Formula';
import { StatTile } from '@/components/ui/StatTile';
import { computeAgeFromBirthDate } from '@/core/dates';
import { DEFAULT_WORKOUT_MET, estimateDailyNeatKcal, resolveDailySteps, WORKOUT_INTENSITIES } from '@/core/tdee';
import type { SmartTdeeResult, UserProfile } from '@/types/biometric';
import { TDEE_PARTS, type TdeePartKey } from './tdeeParts';

interface TdeeComponentSheetProps {
  component: TdeePartKey | null;
  smart: SmartTdeeResult | null;
  profile: UserProfile;
  weightKg: number | null;
  onClose: () => void;
}

interface Explanation {
  method: string;
  /** Left side of the calculation; without it the number was typed by the user */
  formula?: FormulaPart[];
  /** A number that the formula uses and that has its own calculation */
  first?: { formula: FormulaPart[]; result: string };
  /** Not part of the calculation, but good to compare with */
  note?: { label: string; value: string };
}

const r1 = (n: number) => String(Math.round(n * 10) / 10);
const kcal = (n: number) => Math.round(n).toLocaleString();

function explain(part: TdeePartKey, smart: SmartTdeeResult, profile: UserProfile, kg: number): Explanation {
  const { breakdown } = smart;
  const manual = profile.useManualTdeeKcal;

  if ((part === 'bmr' || part === 'eat') && breakdown[part] < smart.formula[part]) {
    return {
      method: 'Limited by your measured expenditure',
      note: { label: manual && part === 'eat' ? 'Your own number' : 'Formula', value: `${kcal(smart.formula[part])} kcal` },
    };
  }

  if (part === 'bmr') {
    if (breakdown.formulaUsed === 'katch' && profile.bodyFatPercent !== undefined) {
      const lean = breakdown.leanBodyMassKg ?? kg * (1 - profile.bodyFatPercent / 100);
      return {
        method: 'Katch-McArdle',
        first: {
          formula: [{ value: r1(kg), name: 'kg' }, '×', { value: `${r1(100 - profile.bodyFatPercent)}%`, name: 'not fat' }],
          result: r1(lean),
        },
        formula: [{ value: '370' }, '+', { value: '21.6' }, '×', { value: r1(lean), name: 'lean kg' }],
      };
    }
    const age = computeAgeFromBirthDate(profile.birthDate) ?? profile.age ?? 28;
    const female = profile.sex === 'female';
    return {
      method: 'Mifflin-St Jeor',
      formula: [
        { value: '10' }, '×', { value: r1(kg), name: 'kg' }, '+',
        { value: '6.25' }, '×', { value: r1(profile.heightCm ?? 175), name: 'cm' }, '−',
        { value: '5' }, '×', { value: String(age), name: 'years' }, female ? '−' : '+',
        { value: female ? '161' : '5', name: female ? 'female' : 'male' },
      ],
    };
  }

  if (part === 'neat') {
    const steps = resolveDailySteps(profile);
    const fromSteps = { label: 'Estimate from steps', value: `${kcal(estimateDailyNeatKcal(smart.formula.bmr, kg, steps))} kcal` };
    const own = manual && typeof profile.customNeatKcal === 'number';
    if (smart.observedWeight > 0) {
      return {
        method: 'The rest of your measured expenditure',
        formula: [
          { value: kcal(smart.tdee), name: 'total' }, '−', { value: kcal(breakdown.bmr), name: 'BMR' }, '−',
          { value: kcal(breakdown.eat), name: 'EAT' }, '−', { value: kcal(breakdown.tef), name: 'TEF' },
        ],
        note: own ? { label: 'Your own number', value: `${kcal(smart.formula.neat)} kcal` } : fromSteps,
      };
    }
    if (own) return { method: 'Your own number', note: fromSteps };
    return {
      method: 'Posture and steps',
      formula: [
        { value: '10%' }, '×', { value: kcal(breakdown.bmr), name: 'BMR' }, '+',
        { value: r1(kg), name: 'kg' }, '×', { value: steps.toLocaleString(), name: 'steps' }, '×', { value: '0.00045' },
      ],
    };
  }

  if (part === 'eat') {
    if (manual) return { method: 'Your own number' };
    const hours = ((profile.workoutsPerWeek ?? 3) * (profile.avgWorkoutMinutes ?? 50)) / 60;
    const met = profile.workoutMet ?? DEFAULT_WORKOUT_MET;
    const level = WORKOUT_INTENSITIES.find((i) => i.met === met)?.label.toLowerCase();
    return {
      method: `${profile.workoutsPerWeek ?? 3} ${level ? `${level} ` : ''}workouts of ${profile.avgWorkoutMinutes ?? 50} min`,
      formula: [
        {
          over: [
            { value: r1(kg), name: 'kg' }, '×',
            '(', { value: r1(met), name: 'MET' }, '−', { value: '1', name: 'in BMR' }, ')', '×',
            { value: r1(hours), name: 'hours' },
          ],
          under: [{ value: '7', name: 'days' }],
        },
      ],
    };
  }

  const rate = Math.max(0, Math.min(0.25, profile.tefPercent ?? APP_CONFIG.defaults.tefPercent));
  const intake = smart.adaptive.avgIntakeKcal;
  return {
    method: 'Share of what you eat',
    formula: [
      { value: `${Math.round(rate * 100)}%` }, '×',
      { value: kcal(intake ?? smart.tdee), name: intake === null ? 'total kcal' : 'kcal eaten' },
    ],
  };
}

/** One part of the daily expenditure: its size, its share and the calculation behind it. */
export function TdeeComponentSheet({ component, smart, profile, weightKg, onClose }: TdeeComponentSheetProps) {
  // Keeps its content while it slides away
  const last = useRef<TdeePartKey | null>(null);
  if (component) last.current = component;
  const part = TDEE_PARTS.find((p) => p.key === (component ?? last.current));
  const info = part && smart ? explain(part.key, smart, profile, weightKg ?? 0) : null;

  return (
    <BottomSheet open={Boolean(component && smart)} onClose={onClose} title={part?.title}>
      {part && smart && info && (
        <div className="space-y-3 pb-2">
          <div className={`${part.tint} grid grid-cols-2 divide-x divide-white/[0.07] rounded-2xl`}>
            <StatTile label={part.label} value={kcal(smart.breakdown[part.key])} unit="kcal" />
            <StatTile
              label="Share"
              value={`${Math.round((smart.breakdown[part.key] / Math.max(1, smart.breakdown.total)) * 100)}%`}
              color={part.color}
            />
          </div>

          <div className="glass-tile rounded-2xl px-3 py-4">
            <p className="text-center text-sm text-zinc-200">{part.about}</p>
            <p className="mt-1 text-center text-[0.72rem] text-zinc-500">{info.method}</p>
            {info.first && (
              <div className="mt-4 border-b border-white/[0.07] pb-3">
                <Formula parts={info.first.formula} result={{ value: info.first.result, name: 'lean kg' }} />
              </div>
            )}
            {info.formula && (
              <div className="mt-4">
                <Formula
                  parts={info.formula}
                  result={{ value: kcal(smart.breakdown[part.key]), name: 'kcal' }}
                  color={part.color}
                />
              </div>
            )}
          </div>

          {info.note && (
            <div className="glass-tile flex h-11 items-center justify-between rounded-2xl px-4 text-xs">
              <span className="text-zinc-400">{info.note.label}</span>
              <span className="tabular font-semibold text-white">{info.note.value}</span>
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
