import { useTranslation } from "react-i18next";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Radix has no empty value for "no filter". */
const ALL = "all";

interface FilterSelectProps<V extends string> {
  id: string;
  label: string;
  value: V | undefined;
  options: { value: V; text: string }[];
  onChange: (value: V | undefined) => void;
}

/** One filter of a list; the first choice is "all". */
export function FilterSelect<V extends string>({ id, label, value, options, onChange }: FilterSelectProps<V>) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value ?? ALL} onValueChange={(next) => onChange(next === ALL ? undefined : (next as V))}>
        <SelectTrigger id={id} className="min-w-28">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t("ai.all")}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
