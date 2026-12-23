import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { XIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { parsePersianDate, selectedMonth } from "@/lib/ai-month";
import {
  COST_NAMES,
  DIMENSION_NAMES,
  OUTCOME_NAMES,
  TASK_NAMES,
  type AiUsageSearch,
  type DimensionName,
} from "@/lib/ai-usage";
import { AiMonthSelect } from "@/components/ai-month-select";
import { FilterSelect } from "@/components/filter-select";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";

interface AiUsageFiltersProps {
  search: AiUsageSearch;
  /** The name of what is filtered by clicking a row (an owner, a clinic, …). */
  nameOf: (dimension: DimensionName) => string;
}

/** The filters of the usage page; all of them live in the address bar. */
export function AiUsageFilters({ search, nameOf }: AiUsageFiltersProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [ranging, setRanging] = useState(!!search.from);
  // Every change starts again at the first page.
  const change = (next: AiUsageSearch) =>
    void navigate({ to: "/ai/usage", search: { ...search, page: undefined, turn: undefined, ...next } });
  const active = DIMENSION_NAMES.filter((name) => search[name]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {!search.from && !ranging && <AiMonthSelect month={selectedMonth(search.month)} />}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setRanging(!ranging);
            if (search.from) change({ from: undefined, to: undefined });
          }}
        >
          {t(ranging ? "ai.usage.range.backToMonth" : "ai.usage.range.open")}
        </Button>
        <FilterSelect
          id="usage-task"
          label={t("ai.usage.filters.task")}
          value={search.task}
          options={TASK_NAMES.map((name) => ({ value: name, text: t(`ai.task.${name}`) }))}
          onChange={(task) => change({ task })}
        />
        <FilterSelect
          id="usage-outcome"
          label={t("ai.usage.filters.outcome")}
          value={search.outcome}
          options={OUTCOME_NAMES.map((name) => ({ value: name, text: t(`ai.outcome.${name}`) }))}
          onChange={(outcome) => change({ outcome })}
        />
        <FilterSelect
          id="usage-cost"
          label={t("ai.usage.filters.cost")}
          value={search.cost}
          options={COST_NAMES.map((name) => ({ value: name, text: t(`ai.costStatus.${name}`) }))}
          onChange={(cost) => change({ cost })}
        />
      </div>
      {ranging && (
        <RangeForm
          key={`${search.from} ${search.to}`}
          from={search.from}
          to={search.to}
          onApply={(from, to) => change({ month: undefined, from, to })}
        />
      )}
      {active.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={t("ai.usage.filters.active")}>
          {active.map((name) => (
            <li key={name}>
              <Button variant="secondary" size="sm" onClick={() => change({ [name]: undefined })}>
                {t(`ai.dimension.${name}`)}: <bdi>{nameOf(name)}</bdi>
                <XIcon data-icon="inline-end" aria-label={t("ai.usage.filters.remove")} />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

interface RangeFormProps {
  from?: string;
  to?: string;
  onApply: (from: string, to: string) => void;
}

/** A range of days instead of a month, both included. */
function RangeForm({ from = "", to = "", onApply }: RangeFormProps) {
  const { t } = useTranslation();
  const [values, setValues] = useState({ from: from.replace(/-/g, "/"), to: to.replace(/-/g, "/") });
  const [invalid, setInvalid] = useState(false);

  function apply() {
    const [first, last] = [parsePersianDate(values.from), parsePersianDate(values.to)];
    if (!first || !last || first > last) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    const text = (value: string) => value.trim().replace(/\//g, "-");
    onApply(text(values.from), text(values.to));
  }

  return (
    <form
      className="flex flex-wrap items-start gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
    >
      <FormField
        id="usage-from"
        label={t("ai.usage.range.from")}
        placeholder="1405/10/01"
        error={invalid ? t("ai.usage.range.invalid") : null}
        inputMode="numeric"
        latin
        value={values.from}
        onChange={(event) => setValues({ ...values, from: event.target.value })}
      />
      <FormField
        id="usage-to"
        label={t("ai.usage.range.to")}
        placeholder="1405/10/10"
        inputMode="numeric"
        latin
        value={values.to}
        onChange={(event) => setValues({ ...values, to: event.target.value })}
      />
      <Button type="submit" variant="secondary" className="mt-6">
        {t("ai.usage.range.apply")}
      </Button>
    </form>
  );
}
