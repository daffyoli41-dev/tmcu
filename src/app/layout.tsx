import type { Metadata } from 'next';
import { FirebaseAnalytics } from '@/components/firebase-analytics';
import './globals.css';
export const metadata: Metadata = { title: 'Trust Mark Credit Union | Banking made clear', description: 'Trust Mark Credit Union online banking' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><FirebaseAnalytics />{children}</body></html>;
}
