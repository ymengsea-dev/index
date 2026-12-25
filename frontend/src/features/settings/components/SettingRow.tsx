import { useId, type CSSProperties, type ReactNode, type SelectHTMLAttributes } from 'react';
import { Icon, styles } from '../../../shared/components/ui/index.ts';
import { groupHeading, select, slider, valueLabel } from './styles.ts';

interface SettingRowProps {
  readonly label: string;
  readonly detail: string;
  /** True when the control is several inputs, such as a segmented control. */
  readonly grouped?: boolean;
  readonly children: ReactNode;
}

/** One setting: its name and a line of help on the left, the control on the right. */
export function SettingRow({ label, detail, grouped = false, children }: SettingRowProps) {
  const labelId = useId();
  const text = (
    <span className={styles.rowsMain}>
      <span id={labelId} className={styles.rowsName}>
        {label}
      </span>
      <span className={`${styles.rowsDetail} ${styles.selectable}`}>{detail}</span>
    </span>
  );
  // A <label> around several radios would pick the first one on any click, so groups use role="group".
  if (grouped) {
    return (
      <div className={styles.rowsRow} role="group" aria-labelledby={labelId}>
        {text}
        {children}
      </div>
    );
  }
  return (
    <label className={styles.rowsRow}>
      {text}
      {children}
    </label>
  );
}

/** A group's title with its "Reset to Default" button (U-5), shown only when there is something to reset. */
export function GroupHeading({ title, canReset, onReset }: { title: string; canReset: boolean; onReset: () => void }) {
  return (
    <div className="flex items-baseline justify-between">
      <h2 className={groupHeading}>{title}</h2>
      {canReset && (
        <button
          type="button"
          className="p-0 border-0 bg-transparent text-sm text-ink-secondary cursor-pointer hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-focus"
          onClick={onReset}
        >
          Reset to Default
        </button>
      )}
    </div>
  );
}

/** A native select with a chevron from the app's icon set in place of the system arrow. */
export function SelectField(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative inline-flex flex-none items-center">
      <select {...props} className={select} />
      <span className="absolute right-2 flex text-ink-secondary pointer-events-none">
        <Icon name="chevronDown" />
      </span>
    </span>
  );
}

interface SliderProps {
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly disabled: boolean;
  readonly format: (value: number) => string;
  readonly onChange: (value: number) => void;
}

export function Slider({ value, min, max, step, disabled, format, onChange }: SliderProps) {
  // The track is filled up to the value; `--fill` feeds the gradient in `slider`.
  const fill = { '--fill': `${String(((value - min) / (max - min)) * 100)}%` } as CSSProperties;
  return (
    <span className="flex items-center gap-3">
      <input
        type="range"
        className={slider}
        style={fill}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => { onChange(Number(event.target.value)); }}
      />
      <span className={valueLabel}>{format(value)}</span>
    </span>
  );
}
