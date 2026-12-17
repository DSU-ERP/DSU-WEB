import { Hanken_Grotesk, IBM_Plex_Mono, Newsreader } from 'next/font/google';

/** The landing page's three faces, self-hosted by next/font (no requests to
 * Google at runtime): Newsreader for heads (roman and italic), Hanken Grotesk
 * for reading and navigation, IBM Plex Mono for the bracketed labels. */
export const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-newsreader',
});

export const hanken = Hanken_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--font-hanken',
});

export const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400'],
  display: 'swap',
  variable: '--font-plex-mono',
});
