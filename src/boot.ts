import { native } from './native';
import { openCameraEarly } from './hooks/openCamera';

/** The Android shortcut that started the app. Imported first, so its work runs beside the rest. */
export const startShortcut = native()?.consumePendingShortcut?.() ?? null;

if (startShortcut === 'barcode') openCameraEarly();
