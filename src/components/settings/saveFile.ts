import { native } from '@/native';
import { showToast } from '@/store/useToast';

/** Saves a text file to Downloads. A WebView ignores download links, so the Android app writes it. */
export function saveFile(name: string, text: string, mime: string): void {
  const bridge = native();
  if (bridge?.saveFile) {
    const address = bridge.saveFile(name, mime, text);
    if (address) showToast('In Downloads', { label: 'Open', run: () => bridge.openFile?.(address, mime) });
    else showToast('Not saved');
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
