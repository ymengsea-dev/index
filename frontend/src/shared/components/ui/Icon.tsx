import { iconPath } from './iconPaths.ts';
import * as styles from './styles.ts';
import type { IconName } from '../../types.ts';

/** 16 px line icon. Decorative: the control next to it carries the accessible name. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className={styles.icon}
      viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d={iconPath(name)} />
    </svg>
  );
}
