import { useRef } from 'react';
import { APP_CONFIG } from '@/config/app';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { computeAgeFromBirthDate } from '@/core/dates';
import { estimateDailyNeatKcal, resolveDailySteps } from '@/core/tdee';
import type { SmartTdeeResult, UserProfile } from '@/types/biometric';

export type TdeeComponentKey = 'bmr' | 'neat' | 'eat' | 'tef';

interface TdeeComponentSheetProps {
  component: TdeeComponentKey | null;
  smart: SmartTdeeResult | null;
  profile: UserProfile;
  weightKg: number | null;
  onClose: () => void;
}

const META: Record<TdeeComponentKey, { short: string; title: string; color: string }> = {
  bmr: { short: 'BMR', title: 'Basal Metabolic Rate', color: '#5B8DEF' },
  neat: { short: 'NEAT', title: 'Non-Exercise Activity', color: '#38BDF8' },
  eat: { short: 'EAT', title: 'Exercise Activity', color: '#34D399' },
  tef: { short: 'TEF', title: 'Thermic Effect of Food', color: '#FBBF24' },
};

function r1(n: number): string {
  return String(Math.round(n * 10) / 10);
}

export function TdeeComponentSheet({
  component,
  smart,
  profile,
  weightKg,
  onClose,
}: TdeeComponentSheetProps) {
  const lastKeyRef = useRef<TdeeComponentKey | null>(null);
  if (component) lastKeyRef.current = component;
  const activeKey = component ?? lastKeyRef.current;

  const meta = activeKey ? META[activeKey] : null;
  const kg = weightKg ?? 0;

  let value = 0;
  let method = '';
  let equation = '';
  let substituted = '';
  let rows: { label: string; value: string }[] = [];

  if (activeKey && smart) {
    const { breakdown } = smart;
    const total = Math.max(1, breakdown.total);
    void total;

    if (activeKey === 'bmr') {
      value = breakdown.bmr;
      if (breakdown.formulaUsed === 'katch' && profile.bodyFatPercent !== undefined) {
        const lbm = breakdown.leanBodyMassKg ?? Math.round(kg * (1 - profile.bodyFatPercent / 100) * 10) / 10;
        method = 'Katch-McArdle';
        equation = '370 + 21.6 × LBM';
        substituted = `370 + 21.6 × ${r1(lbm)} = ${value} kcal`;
        rows = [
          { label: 'Trend Weight', value: `${r1(kg)} kg` },
          { label: 'Body Fat', value: `${r1(profile.bodyFatPercent)}%` },
          { label: 'Lean Body Mass', value: `${r1(lbm)} kg` },
        ];
      } else {
        const heightCm = profile.heightCm ?? 175;
        const age = computeAgeFromBirthDate(profile.birthDate) ?? profile.age ?? 28;
        const sexOffset = profile.sex === 'female' ? -161 : 5;
        const offsetSign = sexOffset >= 0 ? `+ ${sexOffset}` : `− ${Math.abs(sexOffset)}`;
        method = 'Mifflin-St Jeor';
        equation = `10 × kg + 6.25 × cm − 5 × age ${offsetSign}`;
        substituted = `10×${r1(kg)} + 6.25×${heightCm} − 5×${age} ${offsetSign} = ${value} kcal`;
        rows = [
          { label: 'Trend Weight', value: `${r1(kg)} kg` },
          { label: 'Height', value: `${heightCm} cm` },
          { label: 'Age', value: `${age}` },
          { label: 'Sex Offset', value: sexOffset >= 0 ? '+5 (Male)' : '−161 (Female)' },
        ];
      }
    } else if (activeKey === 'neat') {
      value = breakdown.neat;
      const steps = resolveDailySteps(profile);
      const postural = Math.round(breakdown.bmr * 0.1);
      const stepBurn = Math.round(kg * 0.00045 * Math.max(0, steps));
      const formulaNeat = estimateDailyNeatKcal(breakdown.bmr, kg, steps);

      if (smart.observedWeight > 0) {
        method = 'Adaptive Residual';
        equation = 'TDEE − BMR − EAT − TEF';
        substituted = `${smart.tdee} − ${breakdown.bmr} − ${breakdown.eat} − ${breakdown.tef} = ${value} kcal`;
        rows = [
          { label: 'Blended TDEE', value: `${smart.tdee} kcal` },
          { label: 'Formula Prior', value: `${formulaNeat} kcal` },
          { label: 'Daily Steps', value: steps.toLocaleString() },
        ];
      } else if (profile.useManualTdeeKcal && typeof profile.customNeatKcal === 'number') {
        method = 'Manual Override';
        equation = 'User-entered NEAT';
        substituted = `${value} kcal`;
        rows = [
          { label: 'Manual NEAT', value: `${value} kcal` },
          { label: 'Formula Estimate', value: `${formulaNeat} kcal` },
        ];
      } else {
        method = 'Postural + Steps';
        equation = '(BMR × 10%) + (kg × 0.00045 × steps)';
        substituted = `${postural} + ${stepBurn} = ${value} kcal`;
        rows = [
          { label: 'Postural (10% BMR)', value: `${postural} kcal` },
          { label: 'Step Burn', value: `${stepBurn} kcal` },
          { label: 'Daily Steps', value: steps.toLocaleString() },
          { label: 'Trend Weight', value: `${r1(kg)} kg` },
        ];
      }
    } else if (activeKey === 'eat') {
      value = breakdown.eat;
      const workouts = profile.workoutsPerWeek ?? 3;
      const avgMin = profile.avgWorkoutMinutes ?? 50;
      const weeklyHours = (workouts * avgMin) / 60;

      if (profile.useManualTdeeKcal) {
        method = 'Manual Override';
        equation = 'User-entered EAT';
        substituted = `${value} kcal`;
        rows = [{ label: 'Manual EAT', value: `${value} kcal` }];
      } else {
        method = 'Weekly Training METs';
        equation = '(kg × 4.8 MET × weekly hrs) ÷ 7';
        substituted = `(${r1(kg)} × 4.8 × ${r1(weeklyHours)}h) ÷ 7 = ${value} kcal`;
        rows = [
          { label: 'Workouts / Week', value: `${workouts}` },
          { label: 'Avg Duration', value: `${avgMin} min` },
          { label: 'Weekly Volume', value: `${r1(weeklyHours)} h` },
          { label: 'Net Intensity', value: '4.8 MET' },
          { label: 'Trend Weight', value: `${r1(kg)} kg` },
        ];
      }
    } else if (activeKey === 'tef') {
      value = breakdown.tef;
      const tefRate = Math.max(0, Math.min(0.25, profile.tefPercent ?? APP_CONFIG.defaults.tefPercent));
      const tefPct = Math.round(tefRate * 100);
      const baseKcal = smart.adaptive.avgIntakeKcal ?? smart.tdee;
      const baseLabel = smart.adaptive.avgIntakeKcal !== null ? 'Avg Intake' : 'Total TDEE';

      method = `${tefPct}% Thermic Rate`;
      equation = `${baseLabel} × ${tefPct}%`;
      substituted = `${baseKcal.toLocaleString()} × ${tefPct}% = ${value} kcal`;
      rows = [
        { label: baseLabel, value: `${baseKcal.toLocaleString()} kcal` },
        { label: 'TEF Rate', value: `${tefPct}%` },
      ];
    }
  }

  const sharePct = smart && smart.breakdown.total > 0
    ? Math.round((value / smart.breakdown.total) * 100)
    : 0;

  return (
    <BottomSheet
      open={Boolean(component && smart)}
      onClose={onClose}
      size="medium"
      expandable
      title={
        meta ? (
          <span className="inline-flex items-baseline">
            <span className="font-bold tracking-normal text-white">{meta.short}</span>
            <span className="mx-2 text-zinc-600">·</span>
            <span className="text-[0.84rem] font-normal text-zinc-400">{meta.title}</span>
          </span>
        ) : undefined
      }
      subtitle={method || undefined}
    >
      {meta && smart && (
        <div className="space-y-3.5 pb-2">
          {/* Summary Banner */}
          <div className="grid grid-cols-2 divide-x divide-white/[0.06] rounded-2xl bg-[#222636]">
            <div className="px-4 py-3">
              <div className="text-[0.7rem] font-medium tracking-wider text-zinc-400 uppercase">
                Daily
              </div>
              <div className="tabular mt-1 text-xl leading-tight font-semibold text-white">
                {value.toLocaleString()}
                <span className="ml-1 text-xs font-normal text-zinc-400">kcal</span>
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[0.7rem] font-medium tracking-wider text-zinc-400 uppercase">
                Share of TDEE
              </div>
              <div
                className="tabular mt-1 text-xl leading-tight font-semibold"
                style={{ color: meta.color }}
              >
                {sharePct}%
              </div>
            </div>
          </div>

          {/* Formula & Live Substitution */}
          <div className="space-y-2 rounded-2xl bg-[#202433] px-4 py-3 ring-1 ring-white/[0.06]">
            <div className="text-[0.7rem] font-semibold tracking-wider text-zinc-500 uppercase">
              Formula
            </div>
            <div className="tabular text-xs font-medium text-zinc-300">{equation}</div>
            <div
              className="tabular rounded-xl bg-white/[0.04] px-3 py-2 text-xs font-semibold"
              style={{ color: meta.color }}
            >
              {substituted}
            </div>
          </div>

          {/* Inputs */}
          {rows.length > 0 && (
            <div className="overflow-hidden rounded-2xl bg-[#202433] ring-1 ring-white/[0.06]">
              <div className="divide-y divide-white/[0.06]">
                {rows.map((r) => (
                  <div
                    key={r.label}
                    className="flex items-center justify-between px-4 py-2.5 text-xs"
                  >
                    <span className="text-zinc-400">{r.label}</span>
                    <span className="tabular font-semibold text-white">{r.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
}
