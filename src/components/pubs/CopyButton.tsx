'use client';

import { useState } from 'react';

/** Copies `text` to the clipboard and briefly confirms (announced politely). */
export default function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      // Clipboard can be blocked (insecure context, permissions); the text
      // is still selectable in the block.
      setState('failed');
    }
    window.setTimeout(() => setState('idle'), 1800);
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="rounded-sm border border-border bg-paper px-2.5 py-1 text-xs text-text-secondary transition-colors duration-fast hover:border-accent hover:text-accent"
    >
      <span aria-live="polite">
        {state === 'copied' ? 'Copied' : state === 'failed' ? 'Select and copy' : label}
      </span>
    </button>
  );
}
