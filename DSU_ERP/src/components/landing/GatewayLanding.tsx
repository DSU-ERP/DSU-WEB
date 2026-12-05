'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Lenis from 'lenis';
import { ArrowUpRight } from 'lucide-react';
import { GatewayHeroCanvas } from './GatewayHeroCanvas';

const JOURNEY_STEPS = [
  {
    num: '01',
    title: 'Verify your university identity',
    detail: 'Create a student account with your institutional record and activate access in seconds.',
  },
  {
    num: '02',
    title: 'Connect coding & skill profiles',
    detail: 'Sync GitHub, LeetCode, and Hugging Face alongside your official academic record.',
  },
  {
    num: '03',
    title: 'Train with AI interviews & Haki',
    detail: 'Complete voice mock interviews, adaptive assessments, and competency rubrics tailored to target roles.',
  },
  {
    num: '04',
    title: 'Enter live campus placement drives',
    detail: 'Rank transparently across cohorts and get matched directly by the placement office and recruiting partners.',
  },
];

const PORTALS = [
  {
    tag: 'Students',
    title: 'Student Workspace',
    copy: 'AI mock interviews, Haki career intelligence, skill sync, competency evaluation, and live drive applications.',
    cta: 'Sign in',
    href: '/login',
    secondary: 'Create account',
    secondaryHref: '/sign-up',
  },
  {
    tag: 'University',
    title: 'Placement Office',
    copy: 'Manage recruitment drives, review batch analytics, rank cohorts transparently, and coordinate with F.R.I.D.A.Y.',
    cta: 'Officer Sign in',
    href: '/login',
  },
  {
    tag: 'Partners',
    title: 'Company Portal',
    copy: 'Submit drive requests, preview eligible cohorts, and manage campus interview workflows via verified invite.',
    cta: 'Partner Sign in',
    href: '/login',
  },
];

export function GatewayLanding() {
  const heroRef = useRef<HTMLElement>(null);
  const [heroScroll, setHeroScroll] = useState(0);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lenis: Lenis | null = null;
    if (!reducedMotion) {
      lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    }

    const onScroll = () => {
      const h = heroRef.current?.offsetHeight || window.innerHeight;
      setHeroScroll(Math.min(1, Math.max(0, window.scrollY / h)));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    let rafId = 0;
    const tick = (now: number) => {
      lenis?.raf(now);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      lenis?.destroy();
    };
  }, []);

  return (
    <div className="gw-root">
      {/* Centered Floating Top Navigation Bar matching reference video */}
      <header className="gw-nav" role="banner">
        <nav className="gw-nav-inner" aria-label="Primary navigation">
          <div className="gw-nav-side gw-nav-left">
            <a href="#students">How It Works</a>
            <a href="#factory">AI Factory</a>
            <a href="#portals">Portals</a>
          </div>

          <a href="#vision" className="gw-nav-emblem" aria-label="Dayananda Sagar University — top">
            <span aria-hidden="true">||</span>
          </a>

          <div className="gw-nav-side gw-nav-right">
            <Link href="/sign-up">Sign Up</Link>
            <Link href="/login">Sign In</Link>
            <Link href="/login" className="gw-nav-start">
              Get Started
            </Link>
          </div>
        </nav>
      </header>

      {/* Full-Viewport Sunset Campus Gateway Hero */}
      <section ref={heroRef} className="gw-hero" aria-labelledby="gw-hero-title">
        <GatewayHeroCanvas scrollProgress={heroScroll} />

        <div className="gw-hero-shell">
          <div className="gw-hero-headline">
            <h1 id="gw-hero-title">
              <span>Step Through. Launch Stronger.</span>
              <span className="gw-hero-sub">Cross the threshold into AI-driven readiness.</span>
            </h1>
          </div>

          <div className="gw-hero-rule" aria-hidden="true" />

          <div className="gw-hero-columns">
            <p className="gw-hero-kicker">
              A SYSTEM THAT PREPARES, EVALUATES, AND ACCELERATES EVERY DSU STUDENT.
            </p>

            <div className="gw-hero-copy">
              <p>
                Step into Dayananda Sagar University&rsquo;s connected placement ecosystem. DSU Agentic ERP unifies
                AI mock interviews, competency rubrics, Haki intelligence, and transparent cohort rankings.
              </p>
              <p>
                Built for the Harohalli campus alongside the NVIDIA AI Factory — one unified sign-in routes
                students, placement officers, and invited hiring partners to their dedicated workspace.
              </p>
              <div className="gw-hero-actions">
                <Link href="/login" className="gw-btn gw-btn-primary">
                  Enter Portal <ArrowUpRight size={15} strokeWidth={1.6} aria-hidden="true" />
                </Link>
                <Link href="/sign-up" className="gw-btn gw-btn-ghost">
                  Student Sign Up
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 01: Student Journey */}
      <section id="students" className="gw-section" aria-labelledby="students-heading">
        <div className="gw-container">
          <div className="gw-section-head">
            <p className="gw-eyebrow">01 · How It Works</p>
            <h2 id="students-heading">
              From university verification <span>to live placement drives.</span>
            </h2>
          </div>

          <ol className="gw-steps">
            {JOURNEY_STEPS.map((step) => (
              <li key={step.num} className="gw-step">
                <span className="gw-step-num">{step.num}</span>
                <h3>{step.title}</h3>
                <p>{step.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Section 02: NVIDIA AI Factory */}
      <section id="factory" className="gw-section gw-section-alt" aria-labelledby="factory-heading">
        <div className="gw-container gw-factory-grid">
          <div>
            <p className="gw-eyebrow">02 · Campus Infrastructure</p>
            <h2 id="factory-heading">
              Powered by DSU &times; <span>NVIDIA AI Factory</span> at Harohalli.
            </h2>
            <p className="gw-body">
              Every interview simulation, evidence extraction, and F.R.I.D.A.Y. placement recommendation runs on a
              verified institutional pipeline — grounded in real coding profiles, academic records, and rubric
              assessments rather than synthetic claims.
            </p>
          </div>

          <div className="gw-factory-facts">
            <div>
              <span>Systems</span>
              <strong>NVIDIA DGX B200</strong>
            </div>
            <div>
              <span>Architecture</span>
              <strong>NVIDIA Blackwell</strong>
            </div>
            <div>
              <span>Location</span>
              <strong>Harohalli Campus, Bengaluru</strong>
            </div>
          </div>
        </div>
      </section>

      {/* Section 03: Portals */}
      <section id="portals" className="gw-section" aria-labelledby="portals-heading">
        <div className="gw-container">
          <div className="gw-section-head">
            <p className="gw-eyebrow">03 · Workspace Access</p>
            <h2 id="portals-heading">
              One threshold, <span>three dedicated workspaces.</span>
            </h2>
          </div>

          <div className="gw-portal-grid">
            {PORTALS.map((portal) => (
              <article key={portal.title} className="gw-portal-card">
                <p className="gw-eyebrow">{portal.tag}</p>
                <h3>{portal.title}</h3>
                <p>{portal.copy}</p>
                <div className="gw-portal-links">
                  <Link href={portal.href} className="gw-btn gw-btn-primary">
                    {portal.cta} <ArrowUpRight size={14} strokeWidth={1.6} aria-hidden="true" />
                  </Link>
                  {portal.secondary && portal.secondaryHref ? (
                    <Link href={portal.secondaryHref} className="gw-btn gw-btn-ghost">
                      {portal.secondary}
                    </Link>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Compact Editorial Footer */}
      <footer className="gw-footer">
        <div className="gw-container gw-footer-inner">
          <div className="gw-footer-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/college/dsu-official-logo.png"
              alt="Dayananda Sagar University"
              width={2579}
              height={828}
            />
            <span>Harohalli · Bengaluru 562112</span>
          </div>

          <div className="gw-footer-links">
            <Link href="/login">Sign In</Link>
            <Link href="/sign-up">Sign Up</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
