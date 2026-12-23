import Link from "next/link";
import { FactoryLockup } from "@/components/factory/FactoryHeader";
import "./auth.css";

const DOORS = [
  { name: "Student workspace", note: "Preparation, interviews, drives" },
  { name: "Placement office", note: "Drives, rankings, Friday" },
  { name: "Recruiter portal", note: "By invitation" },
];

/** Every account page (sign in, sign up, password reset) shares this frame:
 * the campus at twilight on the left, the form on white on the right. */
export function AuthShell({ children, headline }: { children: React.ReactNode; headline?: React.ReactNode }) {
  return (
    <main id="vision" className="ax">
      <section className="ax-stage" aria-label="DSU and NVIDIA AI Factory">
        <div className="ax-scene-wrap" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="ax-art" src="/assets/landing/photos/campus-twilight-1672.webp" srcSet="/assets/landing/photos/campus-twilight-900.webp 900w, /assets/landing/photos/campus-twilight-1280.webp 1280w, /assets/landing/photos/campus-twilight-1672.webp 1672w, /assets/landing/photos/campus-twilight.webp 2508w" sizes="(max-width: 960px) 100vw, 55vw" alt="" fetchPriority="high" />
          <div className="ax-scene-shade" />
        </div>
        <div className="ax-stage-top">
          <Link href="/" className="ax-logo" aria-label="Dayananda Sagar University home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/college/dsu-official-logo-480.webp" alt="" width={2579} height={828} />
          </Link>
          <FactoryLockup />
        </div>
        <div className="ax-stage-copy">
          <h1 className="ax-display">
            {headline ?? <>One sign-in.<br /><span>Every workspace.</span></>}
          </h1>
          <ul className="ax-doors">
            {DOORS.map((d, i) => (
              <li key={d.name} style={{ "--i": i } as React.CSSProperties}>
                <span className="ax-live" aria-hidden="true" />
                <b>{d.name}</b>
                <span>{d.note}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="ax-panel">
        <div className="ax-panel-inner">{children}</div>
        <p className="ax-legal">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <span>Dayananda Sagar University</span>
        </p>
      </section>
    </main>
  );
}
