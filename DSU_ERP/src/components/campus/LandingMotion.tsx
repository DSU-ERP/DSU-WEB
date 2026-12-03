'use client';

import { useLayoutEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

/**
 * The landing page's scroll story. Everything here is progressive: the server
 * markup is complete and readable without it.
 *
 * Desktop and tablet (min-width 768px, no reduced motion):
 *  1. Hero: the photograph shrinks into a rounded frame and the copy lifts.
 *  4. Steps: a rail fills and each step comes into focus as it is reached.
 *  5. Campus: the drawing is revealed left to right.
 *  6. AI Factory: the head rises, the facts follow in order.
 *  7. Close: the twilight frame opens out to full width.
 * Phones: the same sections, with simple one-time reveals and no pins.
 * Always: the header takes the theme of the section beneath it.
 * Lenis smooths wheel scrolling on GSAP's ticker; touch stays native.
 */
export function LandingMotion() {
  useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const root = document.querySelector<HTMLElement>('.cp');
    if (!root) return;

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lenis: Lenis | null = null;
    let raf: ((t: number) => void) | null = null;
    if (!reduced) {
      lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.95, anchors: true });
      lenis.on('scroll', ScrollTrigger.update);
      raf = (t: number) => lenis!.raf(t * 1000);
      gsap.ticker.add(raf);
      gsap.ticker.lagSmoothing(0);
    }

    const ctx = gsap.context(() => {
      // Nav: solid once the page has left the top.
      // Header: takes the theme of whichever section sits under it (clear over
      // the hero photograph, night over dark sections, paper over light ones).
      const navH = () => document.querySelector<HTMLElement>('.cp-nav-inner')?.offsetHeight ?? 80;
      gsap.utils.toArray<HTMLElement>('[data-nav]').forEach(sec => {
        ScrollTrigger.create({
          trigger: sec, start: () => `top ${navH() / 2}px`, end: () => `bottom ${navH() / 2}px`,
          onToggle: self => { if (self.isActive) root.dataset.nav = sec.dataset.nav; },
        });
      });
      root.dataset.nav = 'clear';

      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference) and (min-width: 768px)', () => {
        root.dataset.story = 'true';

        // 1. Hero → frame.
        gsap.timeline({ scrollTrigger: { trigger: '.cp-hero', start: 'top top', end: 'bottom top', scrub: true } })
          .to('.cp-hero-media', { clipPath: 'inset(7% 4.5% 7% 4.5% round 28px)', ease: 'none' }, 0)
          .to('.cp-hero-photo', { scale: 1.12, yPercent: 6, ease: 'none' }, 0)
          .to('.cp-hero-body', { yPercent: -18, autoAlpha: 0, ease: 'none' }, 0);

        // 4. Steps: rail fill and focus.
        gsap.fromTo('.cp-steps-fill', { scaleY: 0 }, {
          scaleY: 1, ease: 'none',
          scrollTrigger: { trigger: '.cp-steps', start: 'top 60%', end: 'bottom 60%', scrub: 0.5 },
        });
        gsap.utils.toArray<HTMLElement>('.cp-step').forEach(step => {
          ScrollTrigger.create({ trigger: step, start: 'top 62%', end: 'bottom 62%', toggleClass: { targets: step, className: 'is-on' }, onLeave: () => step.classList.add('is-done'), onEnterBack: () => step.classList.remove('is-done') });
        });

        // 5. Campus: the slideshow frame opens up as it arrives.
        gsap.fromTo('.cp-campus-grid .cp-slides-frame', { clipPath: 'inset(12% 10% 12% 10% round 20px)' }, {
          clipPath: 'inset(0% 0% 0% 0% round 20px)', ease: 'none',
          scrollTrigger: { trigger: '.cp-campus-grid .cp-slides', start: 'top 90%', end: 'top 35%', scrub: 0.6 },
        });

        // 6. AI Factory: facts in order.
        gsap.from('.cp-facts > div', {
          x: 48, autoAlpha: 0, duration: 1, stagger: 0.12, ease: 'power3.out',
          scrollTrigger: { trigger: '.cp-facts', start: 'top 80%' },
        });

        // 7. Close: the frame opens out.
        gsap.fromTo('.cp-close-frame', { clipPath: 'inset(10% 8% 10% 8% round 28px)' }, {
          clipPath: 'inset(0% 0% 0% 0% round 0px)', ease: 'none',
          scrollTrigger: { trigger: '.cp-close', start: 'top 90%', end: 'top 15%', scrub: 0.6 },
        });
        gsap.fromTo('.cp-close-media img', { scale: 1.2 }, {
          scale: 1, ease: 'none', scrollTrigger: { trigger: '.cp-close', start: 'top bottom', end: 'bottom bottom', scrub: true },
        });

        return () => { delete root.dataset.story; };
      });

      // Reveals, everywhere motion is allowed: heads and blocks rise once.
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.utils.toArray<HTMLElement>('[data-reveal], .cp-steps-head, .cp-close-body > *').forEach(el => {
          gsap.from(el, { y: 36, autoAlpha: 0, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%' } });
        });
      });
      mm.add('(prefers-reduced-motion: no-preference) and (max-width: 767px)', () => {
        gsap.utils.toArray<HTMLElement>('.cp-step, .cp-facts > div').forEach(el => {
          gsap.from(el, { y: 28, autoAlpha: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
        });
      });
    }, root);

    let alive = true;
    void document.fonts.ready.then(() => { if (alive) ScrollTrigger.refresh(); });
    window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });

    return () => {
      alive = false;
      ctx.revert();
      if (raf) gsap.ticker.remove(raf);
      lenis?.destroy();
    };
  }, []);
  return null;
}
