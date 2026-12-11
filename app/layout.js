import './globals.css';
import '../components/Antigravity.css';
import { Sora, Inter } from 'next/font/google';
import { activeMaintenanceForVisitor } from '../lib/maintenance.js';
import { renderMaintenanceHtml } from '../lib/maintenance-config.js';

const head = Sora({ subsets: ['latin'], variable: '--font-head', display: 'swap' });
const body = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' });

export const metadata = { title: 'SYNTH: think, build, evolve', description: 'Free AI assistant that reads images, plus a web app builder.' };
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#05070f' };
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function RootLayout({ children }) {
  // Fail open: a store problem returns the off default and children render.
  const active = await activeMaintenanceForVisitor().catch(() => null);
  if (active) {
    return (
      <html lang="en" className={`${head.variable} ${body.variable}`}><body>
        <div dangerouslySetInnerHTML={{ __html: renderMaintenanceHtml(active.setting) }} />
      </body></html>
    );
  }
  return (<html lang="en" className={`${head.variable} ${body.variable}`}><body>{children}</body></html>);
}
