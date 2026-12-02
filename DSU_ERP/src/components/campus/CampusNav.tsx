import Link from 'next/link';

/** Destinations of the university site. Only Placements is open; the rest
 * say so when hovered or focused. */
const DESTINATIONS = [
  { name: 'Academics', href: null },
  { name: 'Research', href: null },
  { name: 'Campus', href: null },
  { name: 'Admissions', href: null },
  { name: 'Placements', href: '/login' },
];

/** The bar over the hero: the university, then the AI Factory behind a
 * hairline, in the left corner; the destinations and one Sign in button in
 * the right. It turns solid once the page scrolls (LandingMotion). */
export function CampusNav() {
  return <header className="cp-nav">
    <div className="cp-nav-inner">
      <div className="cp-nav-corner">
        <Link href="/" className="cp-mark" aria-label="Dayananda Sagar University, home">
          {/* Official lockup, light variant for the night photograph. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="cp-mark-light" src="/assets/college/dsu-official-logo.png" alt="" width="2579" height="828"/>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="cp-mark-dark" src="/assets/college/dsu-official-logo-dark.png" alt="" width="2579" height="828"/>
        </Link>
        <p className="cp-cobrand"><b>NVIDIA</b> AI Factory</p>
      </div>
      <nav className="cp-nav-links" aria-label="University">
        <ul>
          {DESTINATIONS.map(d => <li key={d.name}>
            {d.href
              ? <Link href={d.href} className="cp-navlink">{d.name}</Link>
              : <span className="cp-navlink cp-soon" tabIndex={0} aria-label={`${d.name}, coming soon`}>{d.name}<em aria-hidden="true">Coming soon</em></span>}
          </li>)}
        </ul>
        <Link href="/login" className="cp-nav-btn">Sign in</Link>
      </nav>
    </div>
  </header>;
}
