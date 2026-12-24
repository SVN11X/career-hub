import { useState } from "react";
import { isValidPeriodDate, PERIOD_DATE_ERROR } from "../content/period-dates";

interface DateFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
}

export function DateField({ id, label, value, onChange, placeholder, disabled }: DateFieldProps) {
  const valid = isValidPeriodDate(value);
  // A half-typed date is not an error yet. A stored one that is wrong shows at once.
  const [checked, setChecked] = useState(!valid);
  const showError = checked && !valid && !disabled;

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-[var(--muted)]">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setChecked(true)}
        placeholder={placeholder}
        aria-invalid={showError || undefined}
        aria-describedby={showError ? `${id}-error` : undefined}
        className={`std-input font-mono${showError ? " border-[var(--bad)]" : ""}`}
      />
      {showError && (
        <p id={`${id}-error`} className="mt-1 text-xs text-[var(--bad)]">
          {PERIOD_DATE_ERROR}
        </p>
      )}
    </div>
  );
}
