'use client';

import { useId, type ReactNode } from 'react';

/**
 * Small form primitives for the sandbox panel. They are built on native radio
 * and range inputs, so keyboard support (arrow keys, Tab, Space) and screen
 * reader semantics come for free; only the styling is custom.
 */

export function Segmented<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-xs font-medium text-text-secondary">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-sm border border-border bg-bg p-1">
        {options.map((o) => (
          <label key={o.value} className="relative">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="peer sr-only"
            />
            <span className="block cursor-pointer select-none rounded-[6px] px-2 py-1.5 text-center text-sm text-text-secondary transition-colors duration-fast peer-checked:bg-surface peer-checked:font-medium peer-checked:text-text-primary peer-checked:shadow-[inset_0_0_0_1px_#6EA8FF] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent hover:text-text-primary">
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  display,
  disabled,
  hint,
}: {
  label: ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  /** Formatted value shown next to the label (and announced as aria-valuetext). */
  display: string;
  disabled?: boolean;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className={`flex flex-col gap-1 ${disabled ? 'opacity-50' : ''}`}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-xs font-medium text-text-secondary">
          {label}
        </label>
        <output htmlFor={id} className="font-mono text-xs tabular-nums text-text-primary">
          {display}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={display}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-accent"
      />
      {hint && <p className="text-xs text-text-secondary">{hint}</p>}
    </div>
  );
}

export function Button({
  children,
  onClick,
  pressed,
  disabled,
  variant = 'default',
  className = '',
  ariaLabel,
}: {
  children: ReactNode;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
  variant?: 'default' | 'primary' | 'danger';
  className?: string;
  ariaLabel?: string;
}) {
  const tone =
    variant === 'primary'
      ? 'border-accent bg-accent/15 text-text-primary hover:bg-accent/25'
      : variant === 'danger'
        ? 'border-border text-text-secondary hover:border-[#FF6B6B] hover:text-[#FF6B6B]'
        : pressed
          ? 'border-accent bg-accent/10 text-text-primary'
          : 'border-border text-text-secondary hover:border-accent hover:text-text-primary';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={ariaLabel}
      className={`rounded-sm border px-3 py-1.5 text-sm transition-colors duration-fast focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40 ${tone} ${className}`}
    >
      {children}
    </button>
  );
}
