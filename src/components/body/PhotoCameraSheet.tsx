import { useRef, useState } from 'react';
import { SwitchCamera } from 'lucide-react';
import { CameraSheet } from '@/components/food/CameraSheet';
import { CaptureBar } from '@/components/food/CaptureBar';
import { compressImageToDataUrl, photoDataUrl } from '@/core/images';
import { haptics } from '@/core/haptics';
import { captureFrame, useCamera } from '@/hooks/useCamera';
import { showToast } from '@/store/useToast';
import { QuickButton } from '@/components/ui/QuickButton';

interface PhotoCameraSheetProps {
  open: boolean;
  onClose: () => void;
  /** A compact JPEG data URL */
  onPhoto: (dataUrl: string) => void;
}

/** Takes the progress photo of a weigh-in, or picks it from the library. */
export function PhotoCameraSheet({ open, onClose, onPhoto }: PhotoCameraSheetProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const camera = useCamera({ active: open, videoRef, defaultZoom: 1, zoomStorageKey: 'joule:photoZoom', facing });

  return (
    <CameraSheet
      open={open}
      onClose={onClose}
      videoRef={videoRef}
      camera={camera}
      controls={
        <CaptureBar
          ready={camera.status === 'live'}
          onCapture={() => {
            const frame = captureFrame(videoRef.current, camera.zoom);
            if (!frame) return;
            haptics.success();
            onPhoto(photoDataUrl(frame, frame.width, frame.height));
          }}
          onPickFile={(file) =>
            void compressImageToDataUrl(file).then(onPhoto, () => showToast('Photo not valid'))
          }
          extra={
            <QuickButton
              onPress={() => {
                setFacing((f) => (f === 'user' ? 'environment' : 'user'));
              }}
              aria-label="Switch camera"
              title="Switch camera"
              className="glass-btn flex h-12 w-12 items-center justify-center rounded-2xl text-zinc-200 active:scale-95"
            >
              <SwitchCamera className="h-5 w-5" />
            </QuickButton>
          }
        />
      }
    />
  );
}
