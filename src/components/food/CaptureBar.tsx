import { useRef, type ReactNode } from 'react';
import { ImageUp, RotateCcw } from 'lucide-react';
import { haptics } from '@/core/haptics';

interface CaptureBarProps {
  onCapture: () => void;
  /** False while the camera starts or a picture is read */
  ready: boolean;
  onPickFile: (file: File) => void;
  pickDisabled?: boolean;
  /** Turns the shutter into a button that starts again */
  onRetry?: () => void;
  /** Button on the right, such as the camera switch */
  extra?: ReactNode;
}

/** Shutter in the middle, photo library on the left: the same bar for every picture the app takes. */
export function CaptureBar({ onCapture, ready, onPickFile, pickDisabled, onRetry, extra }: CaptureBarProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center px-2">
      <button
        type="button"
        onClick={() => {
          haptics.tap();
          fileRef.current?.click();
        }}
        disabled={pickDisabled}
        aria-label="Choose a photo"
        title="Choose a photo"
        className="glass-btn flex h-12 w-12 items-center justify-center rounded-2xl text-zinc-200 active:scale-95 disabled:opacity-40"
      >
        <ImageUp className="h-5 w-5" />
      </button>
      <button
        type="button"
        onClick={() => {
          haptics.tap();
          (onRetry ?? onCapture)();
        }}
        disabled={!ready && !onRetry}
        aria-label={onRetry ? 'Try again' : 'Take photo'}
        className="group flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-white/80 p-[3px] disabled:opacity-40"
      >
        <span className="glass-accent-violet flex h-full w-full items-center justify-center rounded-full text-white transition-transform duration-100 group-active:scale-88">
          {onRetry && <RotateCcw className="h-5 w-5" />}
        </span>
      </button>
      <div className="justify-self-end">{extra}</div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onPickFile(file);
        }}
      />
    </div>
  );
}
