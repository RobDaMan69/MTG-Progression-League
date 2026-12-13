'use client';
import { useEffect } from 'react';

const WAIT = [1000, 3000, 8000, 20000];

/**
 * Scryfall's image server sometimes turns away part of a burst (a pack editor
 * or collection asks for dozens of cards at once), and a browser never retries
 * a failed <img> by itself, so the card stays blank. This listens for any
 * Scryfall image that fails and tries it again a few times, waiting longer each
 * time; the extra query parameter makes the browser fetch it afresh.
 */
export default function ImageRetry() {
  useEffect(() => {
    const onError = (e: Event) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement)) return;
      const src = img.currentSrc || img.src;
      if (!/^https:\/\/(cards|svgs)\.scryfall\.io\//.test(src)) return;
      const tries = Number(img.dataset.tries ?? 0);
      if (tries >= WAIT.length) return;
      img.dataset.tries = String(tries + 1);
      const base = src.replace(/([?&])retry=\d+$/, '').replace(/[?&]$/, '');
      setTimeout(() => {
        if (img.isConnected) img.src = `${base}${base.includes('?') ? '&' : '?'}retry=${tries + 1}`;
      }, WAIT[tries] + Math.random() * 500);
    };
    // Image errors don't bubble, so listen in the capture phase.
    window.addEventListener('error', onError, true);
    // Images in the server-rendered page can fail before this runs.
    for (const img of document.images) if (img.complete && !img.naturalWidth && img.src) onError({ target: img } as unknown as Event);
    return () => window.removeEventListener('error', onError, true);
  }, []);
  return null;
}
