'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';

export type Slide = { src: string; w: number; h: number; pos: string; caption: string; alt: string };

export const CAMPUS_SLIDES: Slide[] = [
  { src: '/assets/landing/photos/campus-courtyard', w: 2880, h: 752, pos: '50% 55%', caption: 'The central courtyard', alt: 'The central courtyard of the Harohalli campus between the twin towers, with its gardens and fountain' },
  { src: '/assets/landing/photos/ai-centre', w: 1825, h: 929, pos: '50% 50%', caption: 'The NVIDIA AI centre', alt: 'Students working at laptops in the NVIDIA Centre for Artificial Intelligence and High Performance Computing on campus' },
  { src: '/assets/landing/photos/students-colonnade', w: 1600, h: 1066, pos: '50% 40%', caption: 'Students at the colonnade', alt: 'Students leaping in celebration in front of the colonnade' },
];
const DELAY = 3000;

/**
 * A live slideshow of the campus: a new photograph every 3 seconds with a
 * crossfade and a slow drift, a progress bar per slide, previous, next and a
 * pause control. It always advances (the owner's call); it only waits while
 * it is off screen or the tab is hidden. Reduced motion drops the drift.
 */
export function CampusSlideshow({ slides: SLIDES = CAMPUS_SLIDES, label = 'The campus', dark = false }: { slides?: Slide[]; label?: string; dark?: boolean }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(true);
  const [ready, setReady] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { setVisible(e.isIntersecting); if (e.isIntersecting) setReady(true); }, { threshold: 0.2 });
    if (root.current) io.observe(root.current);
    const vis = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', vis);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', vis); };
  }, []);

  const count = SLIDES.length;
  const running = playing && visible;
  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => setIndex(i => (i + 1) % count), DELAY);
    return () => window.clearTimeout(t);
  }, [running, index, count]);

  // Each photograph is fetched just before its turn, not all at once.
  const [wanted, setWanted] = useState(1);
  useEffect(() => { if (visible && ready) setWanted(w => Math.max(w, Math.min(count, index + 2))); }, [visible, ready, index, count]);

  const go = useCallback((d: number) => setIndex(i => (i + d + count) % count), [count]);

  return <div ref={root} className={`cp-slides${dark ? ' cp-slides-dark' : ''}${running ? ' is-running' : ''}`}
    role="region" aria-roledescription="carousel" aria-label={label}>
    <div className="cp-slides-frame">
      {SLIDES.map((s, i) => (i < wanted || i === index) && (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={s.src} className={`cp-slide${i === index ? ' is-active' : ''}`}
          src={`${s.src}${s.w > 900 ? '-900' : ''}.webp`} srcSet={s.w > 900 ? `${s.src}-900.webp 900w, ${s.src}.webp ${s.w}w` : undefined}
          sizes="(max-width: 40rem) 75vw, (max-width: 60rem) 100vw, 60vw" width={s.w} height={s.h} loading="lazy" decoding="async"
          style={{ objectPosition: s.pos }} alt={i === index ? s.alt : ''} aria-hidden={i !== index}/>
      ))}
    </div>
    <div className="cp-slides-bar">
      <p className="cp-label" aria-live={running ? 'off' : 'polite'}>
        <span className="cp-slides-count">{String(index + 1).padStart(2, '0')} / {String(SLIDES.length).padStart(2, '0')}</span>
        {SLIDES[index].caption}
      </p>
      <div className="cp-slides-ticks" aria-hidden="true">
        {SLIDES.map((s, i) => <span key={s.src} className={i === index ? 'is-active' : i < index ? 'is-past' : ''}><span key={i === index ? index : 'x'} style={{ animationDuration: `${DELAY}ms` }}/></span>)}
      </div>
      <div className="cp-slides-ctrl">
        <button type="button" onClick={() => go(-1)} aria-label="Previous photograph"><ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true"/></button>
        <button type="button" onClick={() => setPlaying(p => !p)} aria-label={playing ? 'Pause the slideshow' : 'Play the slideshow'}>
          {playing ? <Pause size={16} strokeWidth={1.5} aria-hidden="true"/> : <Play size={16} strokeWidth={1.5} aria-hidden="true"/>}
        </button>
        <button type="button" onClick={() => go(1)} aria-label="Next photograph"><ChevronRight size={18} strokeWidth={1.5} aria-hidden="true"/></button>
      </div>
    </div>
  </div>;
}
