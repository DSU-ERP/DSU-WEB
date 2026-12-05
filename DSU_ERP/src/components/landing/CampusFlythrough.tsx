'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Lenis from 'lenis';
import { ArrowUpRight } from 'lucide-react';
import { createDsuCampusScene, type CampusSceneController } from './dsuCampusScene';
import { LANDING_CHAPTERS, type LandingChapter } from './LandingChapters';

function computeChapterOpacity(progress: number, win: [number, number, number, number]): number {
  const [inStart, peakStart, peakEnd, outEnd] = win;
  if (progress < inStart || progress > outEnd) return 0;
  if (progress >= peakStart && progress <= peakEnd) return 1;
  if (progress < peakStart) {
    const span = Math.max(0.001, peakStart - inStart);
    return (progress - inStart) / span;
  }
  const span = Math.max(0.001, outEnd - peakEnd);
  return 1 - (progress - peakEnd) / span;
}

export function CampusFlythrough() {
  const runwayRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<CampusSceneController | null>(null);
  const lenisRef = useRef<Lenis | null>(null);

  const [progress, setProgress] = useState(0);
  const [webglReady, setWebglReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const targetProgressRef = useRef(0);
  const smoothProgressRef = useRef(0);
  const pointerTargetRef = useRef({ x: 0, y: 0 });
  const pointerSmoothRef = useRef({ x: 0, y: 0 });

  const scrollToProgress = useCallback((targetP: number) => {
    const runway = runwayRef.current;
    if (!runway) return;
    const maxScroll = Math.max(1, runway.scrollHeight - window.innerHeight);
    const destY = runway.offsetTop + targetP * maxScroll;

    if (lenisRef.current) {
      lenisRef.current.scrollTo(destY, { duration: 1.4 });
    } else {
      window.scrollTo({ top: destY, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const runway = runwayRef.current;
    if (!canvas || !runway) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let lenis: Lenis | null = null;
    if (!reducedMotion) {
      lenis = new Lenis({
        duration: 1.25,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        wheelMultiplier: 0.9,
      });
      lenisRef.current = lenis;
    }

    let controller: CampusSceneController | null = null;
    try {
      controller = createDsuCampusScene(canvas, window.innerWidth, window.innerHeight, () => {
        setWebglReady(true);
      });
      sceneRef.current = controller;
    } catch {
      setWebglFailed(true);
    }

    const updateTargetFromScroll = () => {
      const maxScroll = Math.max(1, runway.scrollHeight - window.innerHeight);
      const raw = (window.scrollY - runway.offsetTop) / maxScroll;
      targetProgressRef.current = Math.min(1, Math.max(0, raw));
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
      pointerTargetRef.current.x = nx;
      pointerTargetRef.current.y = ny;
    };

    const onResize = () => {
      controller?.resize(window.innerWidth, window.innerHeight);
      updateTargetFromScroll();
    };

    window.addEventListener('scroll', updateTargetFromScroll, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', onResize);
    updateTargetFromScroll();

    let rafId = 0;
    const startTime = performance.now();
    let lastUiStateUpdate = -1;

    const tick = (now: number) => {
      lenis?.raf(now);

      const damp = reducedMotion ? 1 : 0.085;
      smoothProgressRef.current += (targetProgressRef.current - smoothProgressRef.current) * damp;
      pointerSmoothRef.current.x += (pointerTargetRef.current.x - pointerSmoothRef.current.x) * 0.06;
      pointerSmoothRef.current.y += (pointerTargetRef.current.y - pointerSmoothRef.current.y) * 0.06;

      const p = smoothProgressRef.current;
      if (controller) {
        controller.setProgress(p, pointerSmoothRef.current.x, pointerSmoothRef.current.y);
        controller.renderFrame((now - startTime) * 0.001);
      }

      if (Math.abs(p - lastUiStateUpdate) > 0.0025 || lastUiStateUpdate < 0) {
        lastUiStateUpdate = p;
        setProgress(p);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', updateTargetFromScroll);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      lenis?.destroy();
      lenisRef.current = null;
      controller?.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Determine nearest active chapter for the Roman numeral rail
  let activeIndex = 0;
  let bestDist = Infinity;
  LANDING_CHAPTERS.forEach((ch, idx) => {
    const d = Math.abs(progress - ch.anchorProgress);
    if (d < bestDist) {
      bestDist = d;
      activeIndex = idx;
    }
  });

  const footerOpacity = Math.max(0, Math.min(1, (progress - 0.87) / 0.1));

  return (
    <div className="dsu-landing">
      {/* Minimal Fixed Luxury Top Bar (matching reference video layout) */}
      <header className="dsu-topbar" role="banner">
        <nav className="dsu-topbar-group dsu-topbar-left" aria-label="Campus chapters">
          <button type="button" onClick={() => scrollToProgress(0)}>
            The Campus
          </button>
          <button type="button" onClick={() => scrollToProgress(0.27)}>
            The Portico
          </button>
        </nav>

        <button
          type="button"
          className="dsu-topbar-brand"
          onClick={() => scrollToProgress(0)}
          aria-label="Dayananda Sagar University — return to start"
        >
          DAYANANDA SAGAR
        </button>

        <div className="dsu-topbar-group dsu-topbar-right">
          <button type="button" className="dsu-hide-mobile" onClick={() => scrollToProgress(0.74)}>
            AI Factory
          </button>
          <Link href="/login" className="dsu-topbar-cta">
            Sign In
          </Link>
        </div>
      </header>

      {/* Scroll Runway driving the pinned WebGL architectural fly-through */}
      <div ref={runwayRef} className="dsu-runway">
        <div className="dsu-viewport">
          {/* Instant SSR Photographic Backdrop + WebGL Fallback */}
          <div
            className={`dsu-backdrop ${webglReady && !webglFailed ? 'is-hidden' : ''}`}
            style={{
              transform: webglFailed ? `scale(${1 + progress * 0.18})` : undefined,
            }}
            aria-hidden="true"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/landing/plates/plate-1.webp"
              alt=""
              width={2048}
              height={1152}
              fetchPriority="high"
            />
          </div>

          {/* Real-Time 3D WebGL Architectural Canvas */}
          <canvas
            ref={canvasRef}
            className={`dsu-canvas ${webglReady && !webglFailed ? 'is-ready' : ''}`}
            aria-label="Interactive 3D architectural tour of Dayananda Sagar University campus"
          />

          {/* Soft Cinematic Edge Vignette for razor-sharp typography legibility */}
          <div className="dsu-vignette" aria-hidden="true" />

          {/* Right-Edge Vertical Roman Numeral Chapter Rail */}
          <nav className="dsu-rail" aria-label="Tour chapters">
            <div className="dsu-rail-track" aria-hidden="true">
              <div className="dsu-rail-fill" style={{ height: `${progress * 100}%` }} />
            </div>
            {LANDING_CHAPTERS.map((ch, idx) => (
              <button
                key={ch.id}
                type="button"
                className={`dsu-rail-item ${idx === activeIndex ? 'is-active' : ''}`}
                onClick={() => scrollToProgress(ch.anchorProgress)}
                aria-label={`Jump to ${ch.eyebrow}`}
                aria-current={idx === activeIndex ? 'step' : undefined}
              >
                {ch.roman}
              </button>
            ))}
          </nav>

          {/* 5 Scroll-Synchronized Editorial Chapter Overlays */}
          {LANDING_CHAPTERS.map((chapter: LandingChapter, idx: number) => {
            const opacity = computeChapterOpacity(progress, chapter.window);
            const visible = opacity > 0.04;
            const translateY = (1 - opacity) * 24;
            const isHero = idx === 0;
            const isFinal = idx === LANDING_CHAPTERS.length - 1;

            return (
              <section
                key={chapter.id}
                className={`dsu-chapter dsu-chapter--${chapter.align} ${isFinal ? 'dsu-chapter--final' : ''}`}
                style={{
                  opacity,
                  transform: `translate3d(0, ${translateY}px, 0)`,
                  pointerEvents: visible ? 'auto' : 'none',
                }}
                aria-hidden={!visible}
              >
                <div className="dsu-chapter-inner">
                  <p className="dsu-eyebrow">{chapter.eyebrow}</p>
                  {isHero ? (
                    <h1>
                      {chapter.titleLead}
                      <br />
                      <em>{chapter.titleItalic}</em>
                    </h1>
                  ) : (
                    <h2>
                      {chapter.titleLead}
                      <br />
                      <em>{chapter.titleItalic}</em>
                    </h2>
                  )}
                  <p className="dsu-copy">{chapter.description}</p>

                  {isHero ? (
                    <div className="dsu-actions">
                      <Link href="/login" className="dsu-btn dsu-btn-primary">
                        Sign in to Portal <ArrowUpRight size={15} strokeWidth={1.5} aria-hidden="true" />
                      </Link>
                      <Link href="/sign-up" className="dsu-btn dsu-btn-ghost">
                        Student Sign Up
                      </Link>
                    </div>
                  ) : null}

                  <div className="dsu-footnote-rule" />
                  <p className="dsu-footnote">{chapter.footnote}</p>
                </div>
              </section>
            );
          })}

          {/* Opening Scroll Cue (bottom-left, fades gently as soon as user enters) */}
          <div
            className="dsu-scroll-cue"
            style={{ opacity: Math.max(0, 1 - progress * 12) }}
            aria-hidden={progress > 0.08}
          >
            <span>Scroll to enter</span>
            <i />
          </div>

          {/* Editorial Closing Footer Band inside Chapter V Terrace (matches video 00:08) */}
          <footer
            className="dsu-footer"
            style={{
              opacity: footerOpacity,
              transform: `translate3d(0, ${(1 - footerOpacity) * 28}px, 0)`,
              pointerEvents: footerOpacity > 0.35 ? 'auto' : 'none',
            }}
            aria-hidden={footerOpacity <= 0.35}
          >
            <div className="dsu-footer-cols">
              <div>
                <p className="dsu-footer-head">Campus</p>
                <p>Dayananda Sagar University</p>
                <p>Harohalli, Bengaluru 562112</p>
                <p>Karnataka, India</p>
              </div>
              <div>
                <p className="dsu-footer-head">Portals</p>
                <p>
                  <Link href="/login">Student Workspace</Link>
                </p>
                <p>
                  <Link href="/login">Placement Office</Link>
                </p>
                <p>
                  <Link href="/login">Company Portal</Link>
                </p>
              </div>
              <div>
                <p className="dsu-footer-head">Ecosystem</p>
                <p>AI Mock Interviews &amp; Haki</p>
                <p>Competency &amp; Cohort Ranking</p>
                <p>NVIDIA AI Factory · F.R.I.D.A.Y.</p>
              </div>
              <div className="dsu-footer-cta-col">
                <Link href="/login" className="dsu-btn dsu-btn-primary dsu-btn-wide">
                  Enter the Portal <ArrowUpRight size={15} strokeWidth={1.5} aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  className="dsu-btn dsu-btn-ghost dsu-btn-wide"
                  onClick={() => scrollToProgress(0)}
                >
                  Return to the Gate
                </button>
              </div>
            </div>

            <div className="dsu-footer-meta">
              <div className="dsu-footer-brand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/college/dsu-official-logo.png"
                  alt="Dayananda Sagar University"
                  width={2579}
                  height={828}
                />
              </div>
              <div className="dsu-footer-legal">
                <Link href="/privacy">Privacy</Link>
                <Link href="/terms">Terms</Link>
                <span>DSU · Harohalli</span>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
