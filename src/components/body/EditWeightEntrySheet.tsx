import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, Trash2, X } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { DatePickerRow } from '@/components/ui/DatePickerRow';
import { FloatingSelect } from '@/components/ui/FloatingSelect';
import { compressImageToDataUrl } from '@/core/images';
import {
  BODY_WEIGHT_UNIT_BY_ID,
  BODY_WEIGHT_UNITS,
  fromKg,
  toKg,
  type BodyWeightUnitId,
} from '@/core/units';
import { toDateKey } from '@/core/dates';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import type { WeightEntry } from '@/types/biometric';

interface EditWeightEntrySheetProps {
  open: boolean;
  entry: WeightEntry | null;
  onClose: () => void;
}

export function EditWeightEntrySheet({ open, entry, onClose }: EditWeightEntrySheetProps) {
  const { profile, upsertWeightEntry, deleteWeightEntry, updateProfile } = useAppStore();
  const [date, setDate] = useState(() => toDateKey());
  const [weight, setWeight] = useState('');
  const [unit, setUnit] = useState<BodyWeightUnitId>(profile.weightUnit ?? 'kg');
  const [bf, setBf] = useState('');
  const [note, setNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const unitOptions = useMemo(
    () => BODY_WEIGHT_UNITS.map((u) => ({ value: u.id, label: u.label })),
    []
  );

  useEffect(() => {
    if (!open) return;
    const preferred = profile.weightUnit ?? 'kg';
    setUnit(preferred);
    if (entry) {
      setDate(entry.date);
      setWeight(String(fromKg(entry.weightKg, preferred)));
      setBf(entry.bodyFatPercent !== undefined ? String(entry.bodyFatPercent) : '');
      setNote(entry.note ?? '');
      setPhotoDataUrl(entry.photoDataUrl);
    } else {
      setDate(toDateKey());
      setWeight('');
      setBf(profile.bodyFatPercent !== undefined ? String(profile.bodyFatPercent) : '');
      setNote('');
      setPhotoDataUrl(undefined);
    }
  }, [open, entry, profile.weightUnit, profile.bodyFatPercent]);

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

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setPhotoDataUrl(dataUrl);
      haptics.tap();
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = Number(weight);
    const kg = toKg(raw, unit);
    if (!Number.isFinite(raw) || kg < 25 || kg > 350 || !date) return;

    haptics.success();
    const bfNum = bf ? Number(bf) : undefined;
    const validBf = bfNum && bfNum >= 3 && bfNum <= 60 ? bfNum : undefined;
    const nextId = `w_${date}`;

    // If user moved an existing weigh-in to another date, remove old record first
    if (entry && entry.id !== nextId) {
      await deleteWeightEntry(entry.id);
    }

    await upsertWeightEntry({
      id: nextId,
      date,
      weightKg: Math.round(kg * 100) / 100,
      bodyFatPercent: validBf,
      note: note.trim() || undefined,
      photoDataUrl,
      createdAt: entry?.createdAt ?? new Date().toISOString(),
    });

    if (validBf !== undefined) {
      await updateProfile({ bodyFatPercent: validBf });
    }
    onClose();
  };

  const handleDelete = async () => {
    if (!entry) return;
    haptics.delete();
    await deleteWeightEntry(entry.id);
    onClose();
  };

  const inputCls =
    'tabular h-12 w-full rounded-xl bg-[#31374B] px-3.5 text-sm text-white placeholder:text-zinc-500 focus:ring-2 focus:ring-[#7C6CF6]/60 focus:outline-none';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      size="medium"
      title="Weigh-in"
      headerRight={
        entry ? (
          <button
            type="button"
            onClick={() => void handleDelete()}
            aria-label="Delete weigh-in"
            title="Delete"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400 active:scale-95 hover:bg-rose-500/25"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        ) : undefined
      }
    >
      <form onSubmit={(e) => void handleSave(e)} className="space-y-3 pb-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handlePickPhoto(e)}
          className="hidden"
        />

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
          <input
            type="number"
            step={BODY_WEIGHT_UNIT_BY_ID[unit].step}
            inputMode="decimal"
            value={weight}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setWeight(e.target.value)}
            placeholder="Weight"
            required
            className="tabular h-12 min-w-0 flex-1 rounded-xl bg-[#31374B] px-3.5 text-base font-semibold text-white placeholder:font-normal placeholder:text-zinc-500 focus:ring-2 focus:ring-[#7C6CF6]/60 focus:outline-none"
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

        {/* Date */}
        <DatePickerRow value={date} onChange={setDate} />

        {/* Body Fat % + inline Photo button */}
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              type="number"
              step="0.5"
              inputMode="decimal"
              value={bf}
              onChange={(e) => setBf(e.target.value)}
              placeholder="Body Fat"
              className={`${inputCls} ${bf ? 'pr-9' : 'pr-16'}`}
            />
            {bf ? (
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs font-medium text-zinc-400">
                %
              </span>
            ) : (
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[0.7rem] text-zinc-600">
                optional
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            aria-label={photoDataUrl ? 'Replace photo' : 'Add photo'}
            title={photoDataUrl ? 'Replace photo' : 'Add photo'}
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl active:scale-95 ${
              photoDataUrl
                ? 'bg-[#7C6CF6]/25 text-[#C4B5FD] hover:bg-[#7C6CF6]/35'
                : 'bg-[#31374B] text-zinc-300 hover:bg-[#31374B] hover:text-white'
            }`}
          >
            <Camera className="h-4 w-4" />
          </button>
        </div>

        <div className="relative">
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

        <div className="pt-1">
          <button
            type="submit"
            className="glass-accent-violet flex h-12 w-full items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold text-white active:scale-[0.98]"
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
            <span>Save</span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
