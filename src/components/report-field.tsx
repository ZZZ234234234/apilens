"use client";

import { useState } from "react";

type Field = "description" | "auth" | "cors" | "pricing" | "docsUrl" | "other";

/**
 * Report-an-error control.
 *
 * There is no backend and no login, so the simplest durable channel is a
 * pre-filled GitHub issue. That keeps the workflow familiar to maintainers and
 * makes every correction publicly auditable — which is the whole point of
 * keeping the catalog in git.
 */
export function ReportField({
  slug,
  name,
  field,
  value,
  repo,
  label,
}: {
  slug: string;
  name: string;
  field: Field;
  value: string;
  repo: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");

  const title = `[data] ${name}: ${field} looks wrong`;

  const body = [
    `**Entry:** \`${slug}\` (${name})`,
    `**Field:** \`${field}\``,
    `**Current value:** \`${value}\``,
    "",
    "**What is wrong:**",
    note.trim() || "_Describe what is incorrect and, if possible, link to the docs that prove it._",
    "",
    "---",
    "Reported from the entry page.",
  ].join("\n");

  const href = `${repo}/issues/new?${new URLSearchParams({ title, body, labels: "data" }).toString()}`;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Report an error with the ${label ?? field} field`}
        className="focus-ring text-xs text-muted underline-offset-2 hover:text-ink hover:underline"
      >
        Report: {label ?? field}
      </button>
    );
  }

  return (
    <div className="mt-2 w-full rounded-lg border border-line bg-surface p-3">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={`note-${slug}-${field}`} className="text-xs font-medium">
          Wrong <code className="font-mono">{label ?? field}</code>? What should it be?
        </label>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="focus-ring shrink-0 text-xs text-muted hover:text-ink"
        >
          Close
        </button>
      </div>
      <textarea
        id={`note-${slug}-${field}`}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={3}
        placeholder="The docs moved, and CORS is now enabled for this endpoint…"
        className="focus-ring mt-1.5 w-full resize-y rounded-md border border-line bg-canvas px-2.5 py-2 text-sm"
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="focus-ring rounded-md bg-ink px-3 py-1.5 text-xs font-medium text-canvas"
        >
          Open issue on GitHub
        </a>
        <span className="text-[11px] text-muted">
          Opens GitHub with the entry and field pre-filled.
        </span>
      </div>
    </div>
  );
}
