import { showToast } from '@/store/useToast';

interface FileBridge {
  /** Writes to the Downloads folder; returns the file's address, or null */
  saveFile?: (name: string, mime: string, text: string) => string | null;
  openFile?: (address: string, mime: string) => void;
}

/** Saves a text file to Downloads. A WebView ignores download links, so the Android app writes it. */
export function saveFile(name: string, text: string, mime: string): void {
  const bridge = (window as Window & { JouleAndroid?: FileBridge }).JouleAndroid;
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
