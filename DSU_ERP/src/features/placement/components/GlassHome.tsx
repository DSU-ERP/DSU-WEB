"use client";

import { useRef, useState, type ReactNode } from "react";
import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import {
  glassDefaults,
  glassVariables,
  glassWorkspaceStyles,
  type GlassSettings,
} from "@/components/ui/adjustable-glass-dashboard";

gsap.registerPlugin(useGSAP);

/** Officer Home is a little more opaque than the stock glass so numbers stay legible over the photo. */
const HOME_GLASS: GlassSettings = { ...glassDefaults, opacity: 0.42, tint: "#eef3e8" };

/**
 * The glass surface for the placement officer Home: campus photo, frosted
 * main panel and a one-time staggered reveal of every `.gw-reveal` panel.
 * The page content itself is server-rendered.
 */
export function GlassHome({
  eyebrow,
  title,
  actions,
  background,
  children,
}: {
  eyebrow: ReactNode;
  title: string;
  actions?: ReactNode;
  background?: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [backgroundFailed, setBackgroundFailed] = useState(false);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const panels = root.current?.querySelectorAll(".gw-reveal");
        if (!panels?.length) return;
        gsap.fromTo(
          panels,
          { y: 12, opacity: 0.45, filter: "blur(3px)" },
          {
            y: 0,
            opacity: 1,
            filter: "blur(0px)",
            duration: 0.48,
            stagger: 0.045,
            ease: "power3.out",
            clearProps: "transform,opacity,filter",
          },
        );
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <div
      ref={root}
      className={`gw-root po-glass${background ? "" : " po-glass-plain"}`}
      style={glassVariables(HOME_GLASS, `color-mix(in srgb, var(--po-glass-base) 80%, ${HOME_GLASS.tint})`)}
    >
      <style>{glassWorkspaceStyles}</style>
      {background && !backgroundFailed && (
        // A decorative, pre-sized local photo; next/image adds nothing behind a blur.
        <img className="gw-room" src={background} alt="" decoding="async" onError={() => setBackgroundFailed(true)} />
      )}
      {background && <div className="gw-room-shade" aria-hidden="true" />}
      <div className="gw-main gw-glass po-glass-main">
        <header className="gw-view-heading">
          <div>
            <p className="gw-greeting">{eyebrow}</p>
            <h1>{title}</h1>
          </div>
          {actions && <div className="gw-heading-action po-glass-actions">{actions}</div>}
        </header>
        {children}
      </div>
    </div>
  );
}
