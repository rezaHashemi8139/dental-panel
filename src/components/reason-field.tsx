import type { ComponentProps } from "react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ReasonFieldProps extends ComponentProps<typeof Textarea> {
  id: string;
  label: string;
  hint: string;
  error: string | null;
}

/** Why something is changed: a required text, with its hint replaced by the error. */
export function ReasonField({ id, label, hint, error, ...textareaProps }: ReasonFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="mb-1">
        {label}
      </Label>
      <Textarea id={id} rows={2} aria-invalid={!!error} aria-describedby={`${id}-hint`} {...textareaProps} />
      <p id={`${id}-hint`} className={error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
        {error ?? hint}
      </p>
    </div>
  );
}
