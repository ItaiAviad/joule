import { useEffect, useMemo, useRef, useState, useId } from 'react';
import { Camera, Trash2, X } from 'lucide-react';
import { SubmitButton } from '@/components/ui/SubmitButton';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FooterIconButton } from '@/components/ui/FooterIconButton';
import { DatePickerRow } from '@/components/ui/DatePickerRow';
import { selectInputSilently } from '@/components/ui/inputSelect';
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
import { afterSheetExit } from '@/core/motion';
import { showUndo } from '@/store/useToast';
import { useStorePick } from '@/store/useAppStore';
import type { WeightEntry } from '@/types/biometric';

interface EditWeightEntrySheetProps {
  open: boolean;
  entry: WeightEntry | null;
  resetKey?: number;
  onClose: () => void;
}

export function EditWeightEntrySheet({ open, entry, resetKey, onClose }: EditWeightEntrySheetProps) {
  // Two copies of this sheet can be mounted, so a fixed id would submit the wrong form
  const formId = useId();
  const { profile, weightEntries, upsertWeightEntry, deleteWeightEntry, updateProfile } = useStorePick('profile', 'weightEntries', 'upsertWeightEntry', 'deleteWeightEntry', 'updateProfile');
  const [date, setDate] = useState(() => toDateKey());
  const [weight, setWeight] = useState('');
  const [unit, setUnit] = useState<BodyWeightUnitId>(profile.weightUnit ?? 'kg');
  const [bf, setBf] = useState('');
  const [note, setNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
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
      setDate(toDateKey());
      setWeight(
        latestWeightEntry ? String(fromKg(latestWeightEntry.weightKg, preferred)) : ''
      );
      const refBf = latestWeightEntry?.bodyFatPercent ?? profile.bodyFatPercent;
      setBf(refBf !== undefined ? String(refBf) : '');
      setNote('');
      setPhotoDataUrl(undefined);
    }
  }, [open, entry, latestWeightEntry, profile.weightUnit, profile.bodyFatPercent]);

  // Separate focus + keyboard effect so async hydration never cancels keyboard opening
  useEffect(() => {
    if (!open) return;
    const focusAndShow = () => {
      const el = weightInputRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      selectInputSilently(el);
      const bridge = (window as Window & { JouleAndroid?: { showKeyboard?: () => void } }).JouleAndroid;
      bridge?.showKeyboard?.();
    };
    const t1 = window.setTimeout(focusAndShow, 120);
    const t2 = window.setTimeout(() => {
      const el = weightInputRef.current;
      if (el && document.activeElement !== el) {
        focusAndShow();
      } else if (el && !userEditedWeightRef.current && el.value) {
        selectInputSilently(el);
      }
    }, 320);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [open, resetKey]);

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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = Number(weight);
    const kg = toKg(raw, unit);
    if (!Number.isFinite(raw) || kg < 25 || kg > 350 || !date) return;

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
      // A weigh-in moved to another date replaces its old record
      if (entry && entry.id !== nextId) void deleteWeightEntry(entry.id);
      void upsertWeightEntry(saved);
      if (validBf !== undefined) void updateProfile({ bodyFatPercent: validBf });
    });
  };

  const handleDelete = () => {
    if (!entry) return;
    haptics.delete();
    onClose();
    afterSheetExit(() => {
      void deleteWeightEntry(entry.id);
      showUndo('Deleted', () => void upsertWeightEntry(entry));
    });
  };

  const inputCls =
    'glass-input tabular h-12 w-full rounded-xl px-3.5 text-sm text-white placeholder:text-zinc-500';

  return (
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
          <SubmitButton label="Save weigh-in" form={formId} />
        </div>
      }
    >
      <form noValidate id={formId} onSubmit={handleSave} className="space-y-3 pb-2">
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
            ref={weightInputRef}
            type="number"
            step={BODY_WEIGHT_UNIT_BY_ID[unit].step}
            inputMode="decimal"
            value={weight}
            onChange={(e) => {
              userEditedWeightRef.current = true;
              setWeight(e.target.value);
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
                ? 'glass-tile-violet text-accent-pale'
                : 'glass-btn text-zinc-200 hover:text-white'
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
      </form>
    </BottomSheet>
  );
}
