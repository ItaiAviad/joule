import { useEffect, useRef, useState, type RefObject } from 'react';
import type { ParsedLabel } from '@/core/labelParser';
import { agreed, voteLabels } from '@/core/labelVotes';
import { captureFrame } from './useCamera';

/** Rest between two looks, and never less than the look took: the preview needs the phone too */
const PAUSE_MS = 150;
/** One sure look is enough after this time */
const ENOUGH_MS = 2500;
/** Older looks can show another side of the pack */
const KEEP = 6;

interface LabelReaderOptions {
  active: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  zoom: number;
  /** Runs once for each time the reader becomes active */
  onRead: (label: ParsedLabel) => void;
}

/**
 * Reads the label while the user aims and ends as soon as two pictures agree, where the phone has a
 * reader of its own. Returns true while a label is in view.
 */
export function useLabelReader({ active, videoRef, zoom, onRead }: LabelReaderOptions): boolean {
  const latest = useRef({ zoom, onRead });
  latest.current = { zoom, onRead };
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!active) return;
    let running = true;
    let timer = 0;
    const loop = async () => {
      const { canReadLive, glanceAtLabel } = await import('@/ocr/readLabel');
      if (!canReadLive()) return;
      const looks: ParsedLabel[] = [];
      let sureSince = 0;
      while (running) {
        const began = performance.now();
        const frame = document.visibilityState === 'visible' ? captureFrame(videoRef.current, latest.current.zoom) : null;
        const label = frame && (await glanceAtLabel(frame).catch(() => null));
        if (!running) break;
        setSeen(Boolean(label));
        if (label) {
          looks.push(label);
          if (looks.length > KEEP) looks.shift();
          if (label.confidence === 1) sureSince ||= performance.now();
          if (agreed(looks) || (sureSince && performance.now() - sureSince > ENOUGH_MS)) {
            const result = voteLabels(looks);
            if (result) {
              running = false;
              latest.current.onRead(result);
            }
            break;
          }
        }
        const rest = Math.max(PAUSE_MS, performance.now() - began);
        await new Promise((resolve) => (timer = window.setTimeout(resolve, rest)));
      }
    };
    void loop();
    return () => {
      running = false;
      window.clearTimeout(timer);
      setSeen(false);
    };
  }, [active, videoRef]);

  return seen;
}
