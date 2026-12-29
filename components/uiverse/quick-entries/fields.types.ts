import type React from 'react';

export type QuickOption = { value: string; label: string };
type BaseField = { label: string; accessibilityLabel?: string; value: string; onChange: (value: string) => void;
  placeholder?: string; disabled?: boolean; invalid?: boolean };
export type QuickSelectProps = BaseField & { options: readonly QuickOption[]; maxDropdownHeight?: number };
export type QuickTextProps = BaseField & { inputMode?: 'numeric' | 'decimal' | 'text'; maxLength?: number; stacked?: boolean;
  suggestions?: readonly string[]; autoFocus?: boolean; onSuggestion?: (value: string) => void };
export type QuickTextareaProps = BaseField & { maxLength?: number };
export type QuickFieldProviderProps = React.PropsWithChildren;
