import { useEffect, useMemo, useRef, useState, useId } from 'react';
import { Camera, Trash2, X } from 'lucide-react';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FooterIconButton } from '@/components/ui/FooterIconButton';
import { DatePickerRow } from '@/components/ui/DatePickerRow';
import { NumberField } from '@/components/ui/NumberField';
import { NumberInput } from '@/components/ui/NumberInput';
import { selectInputSilently } from '@/components/ui/inputSelect';
import { FloatingSelect } from '@/components/ui/FloatingSelect';
import {
  BODY_WEIGHT_UNITS,
  fromKg,
  toKg,
  type BodyWeightUnitId,
} from '@/core/units';
import { useFocusOnOpen } from '@/hooks/useFocusOnOpen';
import { haptics } from '@/core/haptics';
import { afterSheetExit } from '@/core/motion';
import { deleteWeighIn, saveWeighIn } from '@/store/recordActions';
import { useStorePick } from '@/store/useAppStore';
import { PhotoCameraSheet } from './PhotoCameraSheet';
import type { WeightEntry } from '@/types/biometric';

const MAX_KG = 350;

interface EditWeightEntrySheetProps {
  open: boolean;
  entry: WeightEntry | null;
  resetKey?: number;
  onClose: () => void;
}

export function EditWeightEntrySheet({ open, entry, resetKey, onClose }: EditWeightEntrySheetProps) {
  // Two copies of this sheet can be mounted, so a fixed id would submit the wrong form
  const formId = useId();
  const { profile, weightEntries, updateProfile, selectedDate } = useStorePick('profile', 'weightEntries', 'updateProfile', 'selectedDate');
  const [date, setDate] = useState(selectedDate);
  const [weight, setWeight] = useState('');
  const [unit, setUnit] = useState<BodyWeightUnitId>(profile.weightUnit ?? 'kg');
  const [bf, setBf] = useState('');
  const [note, setNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [cameraOpen, setCameraOpen] = useState(false);
  const weightInputRef = useRef<HTMLInputElement | null>(null);
  const userEditedWeightRef = useRef(false);

  const latestWeightEntry = useMemo(() => {
    if (!weightEntries.length) return undefined;
    return [...weightEntries].sort((a, b) => b.date.localeCompare(a.date))[0];
  }, [weightEntries]);

  const unitOptions = useMemo(
    () => BODY_WEIGHT_UNITS.map((u) => ({ value: u.id, label: u.label })),
    []
  );

  useEffect(() => {
    if (!open) {
      userEditedWeightRef.current = false;
      return;
    }
    const preferred = profile.weightUnit ?? 'kg';
    setUnit(preferred);
    if (entry) {
      setDate(entry.date);
      setWeight(String(fromKg(entry.weightKg, preferred)));
      setBf(entry.bodyFatPercent !== undefined ? String(entry.bodyFatPercent) : '');
      setNote(entry.note ?? '');
      setPhotoDataUrl(entry.photoDataUrl);
    } else if (!userEditedWeightRef.current) {
      setDate(selectedDate);
      setWeight(
        latestWeightEntry ? String(fromKg(latestWeightEntry.weightKg, preferred)) : ''
      );
      const refBf = latestWeightEntry?.bodyFatPercent ?? profile.bodyFatPercent;
      setBf(refBf !== undefined ? String(refBf) : '');
      setNote('');
      setPhotoDataUrl(undefined);
    }
  }, [open, entry, latestWeightEntry, profile.weightUnit, profile.bodyFatPercent, selectedDate]);

  useFocusOnOpen(weightInputRef, open, resetKey, (el) => {
    if (!userEditedWeightRef.current && el.value) selectInputSilently(el);
  });

  const handleUnitChange = (nextUnit: BodyWeightUnitId) => {
    if (nextUnit === unit) return;
    const num = Number(weight);
    if (weight && Number.isFinite(num) && num > 0) {
      const kg = toKg(num, unit);
      setWeight(String(fromKg(kg, nextUnit)));
    }
    setUnit(nextUnit);
    void updateProfile({ weightUnit: nextUnit });
  };

  const kg = toKg(Number(weight), unit);
  const canSave = kg >= 25 && kg <= MAX_KG && Boolean(date);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;

    haptics.success();
    const bfNum = bf ? Number(bf) : undefined;
    const validBf = bfNum && bfNum >= 3 && bfNum <= 60 ? bfNum : undefined;
    const nextId = `w_${date}`;

    const saved: WeightEntry = {
      id: nextId,
      date,
      weightKg: Math.round(kg * 100) / 100,
      bodyFatPercent: validBf,
      note: note.trim() || undefined,
      photoDataUrl,
      createdAt: entry?.createdAt ?? new Date().toISOString(),
    };
    onClose();
    afterSheetExit(() => {
      saveWeighIn(saved, entry ?? null);
    });
  };

  const handleDelete = () => {
    if (!entry) return;
    haptics.delete();
    onClose();
    afterSheetExit(() => {
      deleteWeighIn(entry);
    });
  };

  const inputCls =
    'glass-input tabular h-12 w-full rounded-xl px-3.5 text-sm text-white placeholder:text-zinc-500';

  return (
    <>
    <BottomSheet
      open={open}
      onClose={onClose}
      size="tall"
      keepMounted
      footer={
        <div className="flex gap-2.5">
          {entry && (
            <FooterIconButton icon={<Trash2 />} label="Delete weigh-in" tone="rose" onClick={handleDelete} />
          )}
          <SubmitButton label="Save weigh-in" form={formId} disabled={!canSave} />
        </div>
      }
    >
      <form noValidate id={formId} onSubmit={handleSave} className="space-y-3.5 pb-2">
        {photoDataUrl && (
          <div className="relative overflow-hidden rounded-2xl bg-black/40">
            <img
              src={photoDataUrl}
              alt={`Weigh-in ${date}`}
              className="max-h-60 w-full object-contain"
            />
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                setPhotoDataUrl(undefined);
              }}
              aria-label="Remove photo"
              className="absolute top-2 right-2 flex h-9 w-9 items-center justify-center rounded-xl bg-black/70 text-rose-400 active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Weight + Unit (clean placeholder without redundant unit) */}
        <div className="flex items-center gap-2">
          <NumberInput
            ref={weightInputRef}
            max={fromKg(MAX_KG, unit)}
            value={weight}
            onChange={(v) => {
              userEditedWeightRef.current = true;
              setWeight(v);
            }}
            placeholder="Weight"
            required
            className="glass-input tabular h-12 min-w-0 flex-1 rounded-xl px-3.5 text-base font-semibold text-white placeholder:font-normal placeholder:text-zinc-500"
          />
          <div className="w-[78px] shrink-0">
            <FloatingSelect
              compact
              align="right"
              value={unit}
              options={unitOptions}
              onChange={handleUnitChange}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <DatePickerRow compact value={date} onChange={setDate} />
          <NumberField label="Body fat" unit="%" max={60} value={bf} onChange={setBf} />
        </div>

        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note"
              className={`${inputCls} pr-16`}
            />
            {!note && (
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[0.7rem] text-zinc-600">
                optional
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              setCameraOpen(true);
            }}
            aria-label={photoDataUrl ? 'Replace photo' : 'Add photo'}
            title={photoDataUrl ? 'Replace photo' : 'Add photo'}
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl active:scale-95 ${
              photoDataUrl
                ? 'glass-tile-violet text-accent-pale'
                : 'glass-btn text-zinc-200 hover:text-white'
            }`}
          >
            <Camera className="h-4 w-4" />
          </button>
        </div>
      </form>
    </BottomSheet>
    <PhotoCameraSheet
      open={cameraOpen}
      onClose={() => setCameraOpen(false)}
      onPhoto={(photo) => {
        setCameraOpen(false);
        afterSheetExit(() => setPhotoDataUrl(photo));
      }}
    />
    </>
  );
}
