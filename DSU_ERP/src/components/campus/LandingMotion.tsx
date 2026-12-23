'use client';

import { useEffect } from 'react';

/**
 * Starts the landing page's scroll story (landing-story.ts). The page is
 * complete without it, so GSAP and Lenis load only once the page has finished
 * loading and the browser is idle, or as soon as the visitor starts to scroll.
 */
export function LandingMotion() {
  useEffect(() => {
    let stop: (() => void) | null = null, gone = false, started = false, idle = 0, timer = 0;
    const events = ['wheel', 'touchstart', 'keydown', 'scroll'] as const;
    const clear = () => {
      events.forEach(e => window.removeEventListener(e, start));
      window.removeEventListener('load', whenIdle);
      if (idle) window.cancelIdleCallback?.(idle);
      window.clearTimeout(timer);
    };
    function start() {
      if (started) return;
      started = true;
      clear();
      import('./landing-story').then(m => { if (!gone) stop = m.startLandingStory(); }, () => {});
    }
    function whenIdle() {
      // Safari has no requestIdleCallback.
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(start, { timeout: 2500 });
      else timer = window.setTimeout(start, 600);
    }
    events.forEach(e => window.addEventListener(e, start, { passive: true }));
    if (document.readyState === 'complete') whenIdle();
    else window.addEventListener('load', whenIdle, { once: true });
    return () => { gone = true; clear(); stop?.(); };
  }, []);
  return null;
}
