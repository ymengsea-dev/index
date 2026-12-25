import { useId } from 'react';
import { segment, segmentTrack } from './styles.ts';

export interface Segment<T extends string | number> {
  readonly value: T;
  readonly label: string;
}

interface SegmentedControlProps<T extends string | number> {
  readonly segments: readonly Segment<T>[];
  readonly value: T;
  readonly disabled: boolean;
  readonly onChange: (value: T) => void;
}

/** A few choices side by side. Native radios underneath, so arrow keys move between them. */
export function SegmentedControl<T extends string | number>({ segments, value, disabled, onChange }: SegmentedControlProps<T>) {
  const name = useId();
  return (
    <span className={segmentTrack}>
      {segments.map((item) => (
        <label key={String(item.value)} className="flex h-full">
          <input
            type="radio"
            className="peer sr-only"
            name={name}
            checked={item.value === value}
            disabled={disabled}
            onChange={() => { onChange(item.value); }}
          />
          <span className={segment}>{item.label}</span>
        </label>
      ))}
    </span>
  );
}
