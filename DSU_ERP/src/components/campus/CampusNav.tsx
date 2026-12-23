import Link from 'next/link';

/** The bar over the hero: the university in the left corner; NVIDIA AI Factory in the right. It turns solid once the page scrolls (LandingMotion). */
export function CampusNav() {
  return <header className="cp-nav">
    <div className="cp-nav-inner">
      <div className="cp-nav-corner">
        <Link href="/" className="cp-mark" aria-label="Dayananda Sagar University, home">
          {/* Official lockup, light variant for the night photograph. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="cp-mark-light" src="/assets/college/dsu-official-logo-480.webp" alt="" width="2579" height="828"/>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="cp-mark-dark" src="/assets/college/dsu-official-logo-dark-480.webp" alt="" width="2579" height="828"/>
        </Link>
      </div>
      <p className="cp-cobrand"><b>NVIDIA</b> AI Factory</p>
    </div>
  </header>;
}
