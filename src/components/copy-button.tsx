"use client";

import { useState } from "react";

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API needs a secure context; silently no-op on plain HTTP.
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${value}`}
      className="focus-ring shrink-0 rounded-md border border-line px-2 py-1 text-xs text-muted transition-colors hover:border-brand hover:text-ink"
    >
      {copied ? "Copied" : label}
    </button>
  );
}
