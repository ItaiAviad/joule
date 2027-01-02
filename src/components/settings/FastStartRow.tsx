import { useState } from 'react';
import { Zap } from 'lucide-react';
import { APP_CONFIG } from '@/config/app';
import { Switch } from '@/components/ui/ToggleRow';
import { native } from '@/native';
import { SettingsRow } from './SettingsRow';

/** Android only: keeps the app in memory, so the home screen shortcuts open at once. */
export function FastStartRow() {
  const bridge = native();
  const [on, setOn] = useState(() => bridge?.fastStart?.() ?? false);
  if (!bridge?.canFastStart?.()) return null;
  return (
    <SettingsRow
      icon={Zap}
      color={APP_CONFIG.theme.accents.fat}
      title="Fast start"
      subtitle="Stays ready in the background"
      trailing={<Switch checked={on} />}
      onClick={() => {
        bridge.setFastStart?.(!on);
        setOn(!on);
      }}
    />
  );
}
