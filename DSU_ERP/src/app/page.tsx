import type { Metadata } from 'next';
import { CampusFlythrough } from '@/components/landing/CampusFlythrough';
import { cormorant, hanken, plexMono } from './fonts';
import './landing.css';

export const metadata: Metadata = {
  title: 'Dayananda Sagar University · Agentic Placement Portal',
  description:
    'One campus. Infinite possibilities. Enter Dayananda Sagar University’s intelligent placement gateway powered by the NVIDIA AI Factory.',
};

export default function Home() {
  return (
    <main id="vision" tabIndex={-1} className={`${cormorant.variable} ${hanken.variable} ${plexMono.variable}`}>
      <CampusFlythrough />
    </main>
  );
}
