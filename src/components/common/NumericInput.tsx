import { useEffect, useState, type FocusEvent, type KeyboardEvent } from 'react';

export interface NumericInputProps {
  value: number | null | undefined;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  decimals?: number;
  integerOnly?: boolean;
  allowEmpty?: boolean;
  onEmpty?: () => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  title?: string;
  selectOnFocus?: boolean;
}

function formatNumberForDraft(
  value: number | null | undefined,
  decimals: number | undefined,
  integerOnly: boolean,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  if (integerOnly) return String(Math.round(value));
  if (decimals !== undefined) {
    const fixed = value.toFixed(decimals);
    return fixed.replace(/\.?0+$/, '') || '0';
  }
  return Number(value.toPrecision(8)).toString();
}

/**
 * Draft-string controlled numeric input.
 * Prevents cursor jumps while typing decimals ("0.", "12.50") and eliminates SI <-> US round-trip drift.
 */
export function NumericInput({
  value,
  onChange,
  min,
  max,
  decimals,
  integerOnly = false,
  allowEmpty = false,
  onEmpty,
  placeholder,
  className = '',
  disabled = false,
  id,
  ariaLabel,
  title,
  selectOnFocus = false,
}: NumericInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatNumberForDraft(value, decimals, integerOnly));

  useEffect(() => {
    if (!focused) {
      setDraft(formatNumberForDraft(value, decimals, integerOnly));
    }
  }, [value, decimals, integerOnly, focused]);

  const clampValue = (num: number): number => {
    let out = integerOnly ? Math.round(num) : num;
    if (min !== undefined && out < min) out = min;
    if (max !== undefined && out > max) out = max;
    return out;
  };

  const handleChange = (raw: string) => {
    setDraft(raw);
    const trimmed = raw.trim();
    if (trimmed === '') {
      if (allowEmpty && onEmpty) {
        onEmpty();
      }
      return;
    }
    if (trimmed === '-' || trimmed === '.' || trimmed === '-.') {
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return;
    if (min !== undefined && parsed < min) {
      if (min === 0) onChange(0);
      return;
    }
    if (max !== undefined && parsed > max) {
      return;
    }
    onChange(integerOnly ? Math.round(parsed) : parsed);
  };

  const handleFocus = (e: FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    if (selectOnFocus) {
      e.currentTarget.select();
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const trimmed = draft.trim();
    if (trimmed === '') {
      if (allowEmpty && onEmpty) {
        onEmpty();
        setDraft('');
        return;
      }
      setDraft(formatNumberForDraft(value, decimals, integerOnly));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setDraft(formatNumberForDraft(value, decimals, integerOnly));
      return;
    }
    const clamped = clampValue(parsed);
    onChange(clamped);
    setDraft(formatNumberForDraft(clamped, decimals, integerOnly));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      setDraft(formatNumberForDraft(value, decimals, integerOnly));
      e.currentTarget.blur();
    }
  };

  return (
    <input
      id={id}
      type="text"
      inputMode={integerOnly ? 'numeric' : 'decimal'}
      value={draft}
      onChange={(e) => handleChange(e.target.value)}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      disabled={disabled}
      aria-label={ariaLabel}
      title={title}
      className={`eng-num placeholder:text-[#86868B] dark:placeholder:text-[#6E6E73] disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
      autoComplete="off"
      spellCheck={false}
    />
  );
}
