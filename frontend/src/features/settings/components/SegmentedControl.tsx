import { useId } from 'react';
import { segment, segmentTrack } from './styles.ts';
import type { SegmentedControlProps } from '../types.ts';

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
