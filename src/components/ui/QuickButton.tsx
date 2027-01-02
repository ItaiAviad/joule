import type { ButtonHTMLAttributes } from 'react';
import { haptics } from '@/core/haptics';
import { usePressNow } from '@/hooks/usePressNow';
import { endPress } from './tapRescue';

/** Long enough to tell a press from the start of a swipe */
const OPEN_REST_MS = 40;
const stay = () => undefined;

interface QuickButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  onPress: () => void;
}

/** A button that opens something before the finger lifts. Not inside lists: a slow scroll would press it. */
export function QuickButton({ onPress, ...button }: QuickButtonProps) {
  const press = usePressNow(
    (early) => {
      // What opens comes under the finger, and the rest of the touch must not press it
      if (early) endPress();
      haptics.tap();
      onPress();
    },
    stay,
    true,
    OPEN_REST_MS
  );
  return <button type="button" {...button} {...press} />;
}
