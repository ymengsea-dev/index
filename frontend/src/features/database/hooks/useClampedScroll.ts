import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * A sideways scroll box that stays inside its content after the content shrinks, as when a
 * board column goes. WebKit can leave the old position in place and draw the box cut off.
 */
export function useClampedScroll<T extends HTMLElement>(): RefObject<T | null> {
  const box = useRef<T>(null);
  // After every render: any change may have narrowed the content.
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    const furthest = Math.max(0, element.scrollWidth - element.clientWidth);
    if (element.scrollLeft > furthest) element.scrollTo({ left: furthest });
  });
  return box;
}
