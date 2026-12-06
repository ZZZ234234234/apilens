import type { ApiPricing, CorsSupport } from "@/lib/types";
import { pricingLabels } from "@/lib/site";

export function AuthBadge({ auth }: { auth: string }) {
  const isNone = auth === "none";
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
        isNone ? "bg-ok/12 text-ok" : "bg-brand-soft text-brand"
      }`}
    >
      {isNone ? "No auth" : auth === "apikey" ? "API key" : auth === "oauth" ? "OAuth" : auth}
    </span>
  );
}

export function CorsBadge({ cors }: { cors: CorsSupport }) {
  const tone =
    cors === "yes" ? "text-ok" : cors === "no" ? "text-bad" : "text-muted";
  return <span className={`text-xs ${tone}`}>{cors === "unknown" ? "CORS unknown" : `CORS ${cors}`}</span>;
}

export function PricingBadge({ pricing }: { pricing: ApiPricing }) {
  const label = pricingLabels[pricing.model] ?? "Unknown";
  const tone =
    pricing.model === "free"
      ? "bg-ok/12 text-ok"
      : pricing.model === "freemium"
        ? "bg-brand-soft text-brand"
        : pricing.model === "paid"
          ? "bg-warn/15 text-warn"
          : "bg-line/60 text-muted";
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${tone}`}>{label}</span>;
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "brand" | "ok" | "warn" | "bad";
}) {
  const tones: Record<string, string> = {
    neutral: "bg-line/60 text-muted",
    brand: "bg-brand-soft text-brand",
    ok: "bg-ok/12 text-ok",
    warn: "bg-warn/15 text-warn",
    bad: "bg-bad/12 text-bad",
  };
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}
