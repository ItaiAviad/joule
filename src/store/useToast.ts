import { create } from 'zustand';

interface ToastAction {
  label: string;
  run: () => void;
}

interface ToastState {
  /** Changes with every toast, so a new one replaces the old one with a motion */
  id: number;
  message: string | null;
  action: ToastAction | null;
}

export const useToast = create<ToastState>(() => ({ id: 0, message: null, action: null }));

/** Long enough to notice a mistake and reach Undo */
const ACTION_MS = 4200;
const PLAIN_MS = 1600;
let timer = 0;

export function hideToast(): void {
  window.clearTimeout(timer);
  useToast.setState({ message: null, action: null });
}

export function showToast(message: string, action: ToastAction | null = null): void {
  window.clearTimeout(timer);
  useToast.setState((s) => ({ id: s.id + 1, message, action }));
  timer = window.setTimeout(hideToast, action ? ACTION_MS : PLAIN_MS);
}

export const showUndo = (message: string, undo: () => void): void =>
  showToast(message, { label: 'Undo', run: undo });
