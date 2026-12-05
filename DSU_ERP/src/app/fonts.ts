import { Cormorant_Garamond, Geist, Hanken_Grotesk, IBM_Plex_Mono } from 'next/font/google';

/** Geist Light for legacy components that rely on this variable. */
export const geistLight = Geist({
  subsets: ['latin'],
  weight: '300',
  display: 'swap',
  variable: '--font-geist-light',
});

/** Luxury editorial serif for the architectural landing display headings. */
export const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-cormorant',
});

/** Clean geometric sans for body copy on the landing narrative. */
export const hanken = Hanken_Grotesk({
  subsets: ['latin'],
  weight: ['300', '400', '500'],
  display: 'swap',
  variable: '--font-hanken',
});

/** Tracked uppercase mono for chapter kickers and Roman-numeral rails. */
export const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  variable: '--font-plex-mono',
});
