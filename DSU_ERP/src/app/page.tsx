import type { Metadata } from 'next';
import { GatewayLanding } from '@/components/landing/GatewayLanding';
import { hanken, newsreader, plexMono } from './fonts';
import './landing.css';

export const metadata: Metadata = {
  title: 'Dayananda Sagar University · Agentic Placement Portal',
  description:
    'Step through into Dayananda Sagar University’s connected placement ecosystem powered by the NVIDIA AI Factory.',
};

export default function Home() {
  return (
    <main id="vision" tabIndex={-1} className={`${hanken.variable} ${newsreader.variable} ${plexMono.variable}`}>
      <GatewayLanding />
    </main>
  );
}
