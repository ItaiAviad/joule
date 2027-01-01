import type { ReactNode, RefObject } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import type { CameraController } from '@/hooks/useCamera';
import { CameraViewport, type CameraFrame } from './CameraViewport';

interface CameraSheetProps {
  open: boolean;
  onClose: () => void;
  videoRef: RefObject<HTMLVideoElement | null>;
  camera: CameraController;
  frame?: CameraFrame;
  /** At most four words over the picture */
  hint?: string;
  idleLabel?: string;
  keepMounted?: boolean;
  /** Under the picture: `CaptureBar`, or the barcode field */
  controls: ReactNode;
  /** Covers the picture, such as the progress of a scan */
  children?: ReactNode;
}

/** The one camera screen of the app: almost full height, picture on top, controls at the thumb. */
export function CameraSheet({
  open,
  onClose,
  controls,
  children,
  keepMounted,
  ...viewport
}: CameraSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} size="full" fill keepMounted={keepMounted} footer={controls}>
      <CameraViewport {...viewport}>{children}</CameraViewport>
    </BottomSheet>
  );
}
