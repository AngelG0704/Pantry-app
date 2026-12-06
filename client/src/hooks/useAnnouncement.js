import { useCallback, useRef, useState } from 'react';

// For Announcer: [message, announce]. announce('Saved') says it; saying the same words
// again gives a new id, so the screen reader reads them again too.
export function useAnnouncement() {
  const [message, setMessage] = useState(null);
  const count = useRef(0);

  const announce = useCallback((text) => {
    count.current += 1;
    setMessage({ id: count.current, text });
  }, []);

  return [message, announce];
}
