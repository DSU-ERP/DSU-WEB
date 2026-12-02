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
}
