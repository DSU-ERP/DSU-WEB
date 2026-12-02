import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { LandingMotion } from './LandingMotion';
import { CampusSlideshow } from './CampusSlideshow';

/** The steps a student takes (the sign-up flow and the student workspace). */
const STEPS = [
  { title: 'Verify your university email', line: 'Create a student account and open the link we send.' },
  { title: 'Complete your profile', line: 'Education, interests and career goals. Details already on record fill in.' },
  { title: 'Practise', line: 'Mock interviews with the AI interviewer, and competency work.' },
  { title: 'Apply to drives', line: 'The placement office runs each drive and shortlists from the rankings.' },
];

const FACTS = [
  { name: 'NVIDIA DGX B200', note: 'The systems' },
  { name: 'NVIDIA Blackwell', note: 'The architecture' },
  { name: 'Harohalli campus', note: 'Where it is built' },
];

const i = (n: number) => ({ '--i': n }) as React.CSSProperties;

/** The campus front door. Server-rendered and complete without script;
 * LandingMotion adds the scroll story (GSAP) on capable screens. */
export function CampusLanding() {
  return <>
    <LandingMotion/>
    <main id="vision" tabIndex={-1}>
      {/* 1. Hero: the photograph shrinks into a frame as the page scrolls. */}
      <section className="cp-hero" aria-labelledby="cp-title" data-nav="clear">
        <div className="cp-hero-media" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="cp-hero-photo" src="/assets/landing/photos/campus-twilight.webp"
            srcSet="/assets/landing/photos/campus-twilight-900.webp 900w, /assets/landing/photos/campus-twilight-1672.webp 1672w, /assets/landing/photos/campus-twilight.webp 2508w"
            sizes="100vw" width="2508" height="1411" fetchPriority="high" decoding="async" alt=""/>
          <div className="cp-hero-scrim"/>
        </div>

        <div className="cp-container cp-hero-wide cp-hero-body">
          <div className="cp-hero-copy">
            <p className="cp-label cp-rise" style={i(0)}>Dayananda Sagar University, Bengaluru</p>
            <h1 id="cp-title">
              <span className="cp-line"><span className="cp-rise" style={i(1)}>One campus.</span></span>
              <span className="cp-line"><span className="cp-rise" style={i(2)}>Infinite</span></span>
              <span className="cp-line"><em className="cp-rise" style={i(3)}>possibilities.</em></span>
            </h1>
            <p className="cp-hero-lede cp-rise" style={i(4)}>Practise interviews, apply to campus drives and track your placement record. The placement office runs every drive from here.</p>
            <div className="cp-hero-actions cp-rise" style={i(5)}>
              <Link href="/login" className="cp-hero-btn">Enter the placement portal <ArrowUpRight aria-hidden="true" size={18} strokeWidth={1.5}/></Link>
              <Link href="/sign-up" className="cp-hero-btn cp-hero-btn-ghost">Create a student account</Link>
            </div>
          </div>
        </div>

      </section>

      {/* 4. Steps: a line fills as each step comes into focus. */}
      <section id="students" className="cp-section cp-steps-wrap" aria-labelledby="steps-title" data-nav="light">
        <div className="cp-container cp-hero-wide cp-steps-grid">
          <header className="cp-head cp-steps-head">
            <p className="cp-label"><span className="cp-dot" aria-hidden="true"/>For students</p>
            <h2 id="steps-title">From first sign&#8209;in <em>to an offer.</em></h2>
            <p className="cp-lede">Four steps, from the email in your inbox to the drives you apply for.</p>
            <Link href="/sign-up" className="cp-bracket cp-on-paper"><span aria-hidden="true">[</span> Create a student account <span aria-hidden="true">]</span></Link>
            <figure className="cp-steps-photo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/landing/photos/internship-900.webp" srcSet="/assets/landing/photos/internship-900.webp 900w, /assets/landing/photos/internship.webp 1750w"
                sizes="(max-width: 60rem) 100vw, 36vw" width="1750" height="1394" loading="lazy" decoding="async"
                alt="A mentor guiding students through work on a laptop"/>
            </figure>
          </header>
          <div className="cp-steps-col">
            <span className="cp-steps-rail" aria-hidden="true"><span className="cp-steps-fill"/></span>
            <ol className="cp-steps">
              {STEPS.map((s, n) => <li key={s.title} className="cp-step" style={i(n)}>
                <span className="cp-step-num" aria-hidden="true">{String(n + 1).padStart(2, '0')}</span>
                <div><h3>{s.title}</h3><p>{s.line}</p></div>
              </li>)}
            </ol>
          </div>
        </div>
      </section>

      {/* 5. Campus: a live slideshow. */}
      <section className="cp-section" aria-labelledby="campus-title" data-nav="light">
        <div className="cp-container cp-hero-wide cp-campus-grid">
          <header className="cp-head" data-reveal>
            <p className="cp-label">Harohalli, Bengaluru</p>
            <h2 id="campus-title">A campus built <em>to learn in.</em></h2>
            <p className="cp-lede">The courtyard, the AI centre and the colonnade of the university at Harohalli, where students prepare for placements and the drives are held.</p>
          </header>
          <CampusSlideshow/>
        </div>
      </section>

      {/* 6. AI Factory: one night band. */}
      <section className="cp-section cp-night" aria-labelledby="factory-title" data-nav="dark">
        <div className="cp-container cp-hero-wide cp-split cp-split-end">
          <header className="cp-head" data-reveal>
            <p className="cp-label"><b>NVIDIA</b>&nbsp;AI Factory</p>
            <h2 id="factory-title">India&apos;s first AI&#8209;first factory is being built <em>on this campus.</em></h2>
            <p className="cp-lede">Announced with NVIDIA in February 2026, alongside six industry-integrated Centres of Excellence.</p>
          </header>
          <div className="cp-factory-side">
            <figure className="cp-factory-photo" data-reveal>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/landing/photos/innovation-labs-900.webp" srcSet="/assets/landing/photos/innovation-labs-900.webp 900w, /assets/landing/photos/innovation-labs.webp 1750w"
                sizes="(max-width: 60rem) 100vw, 40vw" width="1750" height="1394" loading="lazy" decoding="async"
                alt="Faculty and students working together at a laptop in an innovation lab"/>
            </figure>
            <dl className="cp-facts">
              {FACTS.map((f, n) => <div key={f.name} style={i(n)}><dt>{f.name}</dt><dd>{f.note}</dd></div>)}
            </dl>
          </div>
        </div>
      </section>

      {/* 7. Close: the campus at twilight returns, opening out behind the sign-in. */}
      <section className="cp-close" aria-labelledby="close-title" data-nav="dark">
        <div className="cp-close-frame">
          <div className="cp-close-media" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/landing/photos/campus-twilight-1672.webp"
              srcSet="/assets/landing/photos/campus-twilight-900.webp 900w, /assets/landing/photos/campus-twilight-1672.webp 1672w, /assets/landing/photos/campus-twilight.webp 2508w"
              sizes="100vw" width="1672" height="941" loading="lazy" decoding="async" alt=""/>
          </div>
          <div className="cp-container cp-hero-wide cp-close-body">
            <div className="cp-head">
              <h2 id="close-title">Sign in to the <em>placement portal.</em></h2>
              <p className="cp-lede">Students and placement officers sign in with their university email. Recruiters join through the invitation link sent by the placement office.</p>
            </div>
            <div className="cp-hero-actions">
              <Link href="/login" className="cp-hero-btn">Sign in <ArrowUpRight aria-hidden="true" size={18} strokeWidth={1.5}/></Link>
              <Link href="/forgot-password" className="cp-hero-btn cp-hero-btn-ghost">Reset your password</Link>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="cp-seal" src="/assets/college/dsu-seal-crest.png" alt="Seal of Dayananda Sagar University" width="192" height="192" loading="lazy" decoding="async"/>
          </div>
        </div>
      </section>
    </main>

    <footer className="cp-footer" data-nav="dark">
      <div className="cp-container cp-hero-wide cp-footer-grid">
        <div className="cp-footer-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/college/dsu-official-logo.png" alt="Dayananda Sagar University" width="2579" height="828" loading="lazy"/>
          <p className="cp-label">Bengaluru, India</p>
        </div>
        <nav aria-labelledby="foot-portal">
          <p id="foot-portal" className="cp-label">Placement portal</p>
          <ul>
            <li><Link href="/login">Sign in</Link></li>
            <li><Link href="/sign-up">Create a student account</Link></li>
            <li><Link href="/forgot-password">Reset your password</Link></li>
          </ul>
        </nav>
        <nav aria-labelledby="foot-legal">
          <p id="foot-legal" className="cp-label">University</p>
          <ul><li><Link href="/privacy">Privacy</Link></li><li><Link href="/terms">Terms</Link></li></ul>
        </nav>
        <p className="cp-colophon">© Dayananda Sagar University</p>
      </div>
    </footer>
  </>;
}
