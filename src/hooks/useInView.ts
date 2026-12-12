'use client';

import { useEffect, useRef, useState } from 'react';

/** True while the element is on (or near) the screen. Starts true so the server render and a browser without IntersectionObserver show the live state. */
export function useInView<T extends HTMLElement>(margin = '120px') {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [margin]);
  return [ref, inView] as const;
}
