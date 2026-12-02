import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

// Changing pages here doesn't reload anything, so focus would stay on the link that was
// clicked (or be lost with it) and a screen reader would say nothing. This moves focus
// to the given element when the path changes. The first load is left to the browser.
export function useRouteFocus(ref) {
  const { pathname } = useLocation();
  const previous = useRef(pathname);

  useEffect(() => {
    if (previous.current === pathname) {
      return;
    }

    previous.current = pathname;
    ref.current?.focus();
  }, [pathname, ref]);
}
