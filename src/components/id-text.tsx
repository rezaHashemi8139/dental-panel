import { useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/** Longer IDs lose their middle. */
const SHOWN = 18;

/** A technical ID: left-to-right, shortened in the middle, whole on hover, with a copy button. */
export function IdText({ value, className }: { value: string; className?: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  if (!value) return <>{t("common.empty")}</>;
  const text = value.length > SHOWN ? `${value.slice(0, 8)}…${value.slice(-6)}` : value;

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // No access to the clipboard: the whole ID is still shown on hover.
    }
  }

  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <span dir="ltr" className="font-mono text-xs" title={value}>
        {text}
      </span>
      <Button type="button" variant="ghost" size="icon-xs" title={t("ai.copyId")} aria-label={t("ai.copyId")} onClick={() => void copy()}>
        {copied ? <CheckIcon /> : <CopyIcon />}
      </Button>
    </span>
  );
}
