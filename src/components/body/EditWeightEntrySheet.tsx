import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Trash2, X } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { compressImageToDataUrl } from '@/core/images';
import { haptics } from '@/core/haptics';
import { useAppStore } from '@/store/useAppStore';
import type { WeightEntry } from '@/types/biometric';

interface EditWeightEntrySheetProps {
  entry: WeightEntry | null;
  onClose: () => void;
}

export function EditWeightEntrySheet({ entry, onClose }: EditWeightEntrySheetProps) {
  const { upsertWeightEntry, deleteWeightEntry, updateProfile } = useAppStore();
  const [date, setDate] = useState('');
  const [weight, setWeight] = useState('');
  const [bf, setBf] = useState('');
  const [note, setNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!entry) return;
    setDate(entry.date);
    setWeight(String(entry.weightKg));
    setBf(entry.bodyFatPercent !== undefined ? String(entry.bodyFatPercent) : '');
    setNote(entry.note ?? '');
    setPhotoDataUrl(entry.photoDataUrl);
  }, [entry]);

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
    if (!entry) return;
    const kg = Number(weight);
    if (!Number.isFinite(kg) || kg < 25 || kg > 350 || !date) return;

    haptics.success();
    const bfNum = bf ? Number(bf) : undefined;
    const validBf = bfNum && bfNum >= 3 && bfNum <= 60 ? bfNum : undefined;
    const nextId = `w_${date}`;

    // If user moved the weigh-in to another date, remove old record first
    if (entry.id !== nextId) {
      await deleteWeightEntry(entry.id);
    }

    await upsertWeightEntry({
      id: nextId,
      date,
      weightKg: Math.round(kg * 100) / 100,
      bodyFatPercent: validBf,
      note: note.trim() || undefined,
      photoDataUrl,
      createdAt: entry.createdAt,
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
    <BottomSheet open={Boolean(entry)} onClose={onClose} size="medium" title="Edit Weigh-in">
      {entry && (
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4 pb-2">
          {/* Progress Photo */}
          <div className="space-y-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handlePickPhoto(e)}
              className="hidden"
            />
            {photoDataUrl ? (
              <div className="relative overflow-hidden rounded-2xl bg-black/40">
                <img
                  src={photoDataUrl}
                  alt={`Weigh-in ${date}`}
                  className="max-h-72 w-full object-contain"
                />
                <div className="absolute top-2 right-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex h-9 items-center gap-1.5 rounded-xl bg-black/70 px-3 text-xs font-medium text-white active:scale-95"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>Replace</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      setPhotoDataUrl(undefined);
                    }}
                    aria-label="Remove photo"
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-black/70 text-rose-400 active:scale-95"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#232736] text-xs font-medium text-zinc-300 active:scale-[0.98] hover:text-white"
              >
                <Camera className="h-4 w-4 text-[#A78BFA]" />
                <span>{uploading ? 'Processing photo...' : 'Add Progress Photo'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10px] font-medium text-zinc-400 uppercase">Weight (kg)</label>
              <input
                type="number"
                step="0.05"
                inputMode="decimal"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                required
                className={inputCls}
              />
            </div>
            <div>
              <label className="text-[10px] font-medium text-zinc-400 uppercase">Body Fat %</label>
              <input
                type="number"
                step="0.5"
                inputMode="decimal"
                value={bf}
                onChange={(e) => setBf(e.target.value)}
                placeholder="Optional"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] font-medium text-zinc-400 uppercase">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className={inputCls}
            />
          </div>

          <div>
            <label className="text-[10px] font-medium text-zinc-400 uppercase">Note</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note"
              className={inputCls}
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-rose-500/15 px-4 text-xs font-semibold text-rose-400 active:scale-95"
            >
              <Trash2 className="h-4 w-4" />
              <span>Delete</span>
            </button>
            <button
              type="submit"
              className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#7C6CF6] text-sm font-semibold text-white active:scale-[0.98]"
            >
              <Check className="h-4 w-4 stroke-[2.5]" />
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}
