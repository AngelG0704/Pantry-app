import { useEffect } from 'react';

const APP_NAME = 'Pantry App';

// Names the browser tab after the page, so tabs, history and screen readers can tell
// pages apart. It sets document.title rather than rendering <title>, because
// index.html already has one and the browser only reads the first.
export function usePageTitle(title) {
  useEffect(() => {
    document.title = `${title} · ${APP_NAME}`;

    return () => {
      document.title = APP_NAME;
    };
  }, [title]);
}
