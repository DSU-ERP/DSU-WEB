<<<<<<< Updated upstream
import { Navbar } from '@/components/layout/Navbar';
import { CampusPortal } from '@/components/animation/CampusPortal';
import { SmoothScroll } from '@/components/animation/SmoothScroll';
import { inspectAssets } from '@/lib/animation/assetValidation';
import { geistLight } from './fonts';
export default async function Home() {
  const assets = await inspectAssets();
  const hasArtwork = assets.illustration === '/assets/college/grand-exploded-reference.png' && assets.width === 1672 && assets.height === 941;
  return <><SmoothScroll/><Navbar/><main id="vision" tabIndex={-1} className={geistLight.variable}>
    <CampusPortal src={hasArtwork ? assets.enhancedIllustration ?? assets.illustration! : null}/>
  </main></>;
=======
import type { Metadata } from 'next';
import { CampusNav } from '@/components/campus/CampusNav';
import { CampusLanding } from '@/components/campus/CampusLanding';
import { hanken, newsreader, plexMono } from './fonts';
import './campus.css';

export const metadata: Metadata = {
  title: 'Dayananda Sagar University · Placement Portal',
  description: 'The placement portal of Dayananda Sagar University, Bengaluru: students and the placement office sign in here.',
};

export default function Home() {
  return <div className={`cp ${newsreader.variable} ${hanken.variable} ${plexMono.variable}`}>
    <CampusNav/>
    <CampusLanding/>
  </div>;
>>>>>>> Stashed changes
}
