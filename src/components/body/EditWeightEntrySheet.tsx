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
    'tabular mt-1 w-full rounded-xl bg-[#232736] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:ring-2 focus:ring-[#A78BFA]/60 focus:outline-none';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      size="medium"
      title="Weigh-in"
      headerRight={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            aria-label={photoDataUrl ? 'Replace photo' : 'Add photo'}
            title={photoDataUrl ? 'Replace photo' : 'Add photo'}
            className={`flex h-9 w-9 items-center justify-center rounded-full active:scale-95 ${
              photoDataUrl
                ? 'bg-[#7C6CF6]/25 text-[#C4B5FD] hover:bg-[#7C6CF6]/35'
                : 'bg-white/[0.08] text-zinc-300 hover:bg-white/[0.14] hover:text-white'
            }`}
          >
            <Camera className="h-4 w-4" />
          </button>
          {entry && (
            <button
              type="button"
              onClick={() => void handleDelete()}
              aria-label="Delete weigh-in"
              title="Delete"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-500/15 text-rose-400 active:scale-95 hover:bg-rose-500/25"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      }
    >
      <form onSubmit={(e) => void handleSave(e)} className="space-y-4 pb-2">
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
                className="max-h-72 w-full object-contain"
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

          <div className="grid grid-cols-[1fr_auto] gap-2.5">
            <div>
              <label className="text-[10px] font-medium text-zinc-400 uppercase">Weight</label>
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  type="number"
                  step={BODY_WEIGHT_UNIT_BY_ID[unit].step}
                  inputMode="decimal"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  required
                  className="tabular h-12 min-w-0 flex-1 rounded-xl bg-[#232736] px-3 text-sm text-white placeholder:text-zinc-500 focus:ring-2 focus:ring-[#A78BFA]/60 focus:outline-none"
                />
                <div className="w-[74px] shrink-0">
                  <FloatingSelect
                    compact
                    align="right"
                    value={unit}
                    options={unitOptions}
                    onChange={handleUnitChange}
                  />
                </div>
              </div>
            </div>
            <div className="w-24">
              <label className="flex items-baseline gap-1 text-[10px] font-medium text-zinc-400 uppercase">
                <span>BF %</span>
                <span className="text-[9px] font-normal tracking-normal text-zinc-600 normal-case">
                  optional
                </span>
              </label>
              <input
                type="number"
                step="0.5"
                inputMode="decimal"
                value={bf}
                onChange={(e) => setBf(e.target.value)}
                placeholder="15"
                className="tabular mt-1 h-12 w-full rounded-xl bg-[#232736] px-3 text-sm text-white placeholder:text-zinc-600 focus:ring-2 focus:ring-[#A78BFA]/60 focus:outline-none"
              />
            </div>
          </div>

          <DatePickerRow value={date} onChange={setDate} />

          <div>
            <label className="flex items-baseline gap-1 text-[10px] font-medium text-zinc-400 uppercase">
              <span>Note</span>
              <span className="text-[9px] font-normal tracking-normal text-zinc-600 normal-case">
                optional
              </span>
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Morning fasted, post-workout..."
              className={inputCls}
            />
          </div>

          <button
            type="submit"
            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-[#7C6CF6] text-sm font-semibold text-white active:scale-[0.98]"
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
            <span>Save</span>
          </button>
        </form>
    </BottomSheet>
  );
}
