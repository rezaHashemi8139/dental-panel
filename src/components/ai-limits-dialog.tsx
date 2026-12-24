import { useState } from "react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import type { AiLimits } from "@/gen/dental/v1/admin_ai_pb";
import {
  LIMIT_GROUPS,
  LIMITS,
  isLimitOff,
  limitValue,
  parseLimit,
  setLimits,
  type LimitGroup,
  type LimitName,
} from "@/lib/ai-limits";
import { useFormat } from "@/lib/format";
import { AiActionDialog } from "@/components/ai-action-dialog";
import { FormField } from "@/components/form-field";

interface AiLimitsDialogProps {
  group: LimitGroup;
  limits: AiLimits;
  onOpenChange: (open: boolean) => void;
}

/** Changes the limits of one card. The page reloads once saved. Mounted only while open. */
export function AiLimitsDialog({ group, limits, onOpenChange }: AiLimitsDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const names: readonly LimitName[] = LIMIT_GROUPS[group];
  const [texts, setTexts] = useState<Partial<Record<LimitName, string>>>(() =>
    Object.fromEntries(
      names.map((name) => [name, isLimitOff(limits, name) ? "" : (limitValue(limits, name)?.toString() ?? "")]),
    ),
  );
  const values = names.map((name) => ({ name, value: parseLimit(name, texts[name] ?? "") }));

  async function save(reason: string) {
    // A save replaces every limit, so it starts from the server's newest ones: another
    // administrator may have changed another card since this page was loaded.
    const newest = (await adminClient.getAiLimits({})).limits ?? limits;
    const changes = Object.fromEntries(values.flatMap(({ name, value }) => (value === null ? [] : [[name, value]])));
    await adminClient.updateAiLimits({ limits: setLimits(newest, changes), reason });
  }

  return (
    <AiActionDialog
      title={t(`ai.limits.${group}.title`)}
      description={t(`ai.limits.${group}.description`)}
      submitLabel={t("ai.save")}
      blocked={values.some(({ value }) => value === null)}
      onSubmit={save}
      onOpenChange={onOpenChange}
    >
      {values.map(({ name, value }) => {
        const { unit, min, max, optional }: { unit: string; min: number; max?: number; optional?: true } =
          LIMITS[name];
        const range =
          max === undefined
            ? t("ai.limits.atLeast", { min: format.number(min) })
            : t("ai.limits.range", { min: format.number(min), max: format.number(max) });
        return (
          <FormField
            key={name}
            id={`limit-${name}`}
            label={t(`ai.limits.fields.${name}`)}
            // With separators and in words, so that a zero too many shows.
            hint={
              optional && value === 0n
                ? t("ai.limits.offWhenEmpty")
                : unit === "rials" && value !== null
                  ? format.rials(value)
                  : range
            }
            error={texts[name] && value === null ? range : null}
            inputMode="numeric"
            latin
            value={texts[name]}
            onChange={(event) => setTexts({ ...texts, [name]: event.target.value })}
          />
        );
      })}
    </AiActionDialog>
  );
}
