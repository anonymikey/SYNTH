import './globals.css';
import '../components/Antigravity.css';
import { Sora, Inter } from 'next/font/google';
import { activeMaintenanceForVisitor } from '../lib/maintenance.js';
import { renderMaintenanceHtml } from '../lib/maintenance-config.js';
import { isOwnerSession } from '../lib/auth.js';
import MaintenanceWarning from '../components/MaintenanceWarning.js';

const head = Sora({ subsets: ['latin'], variable: '--font-head', display: 'swap' });
const body = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' });

export const metadata = { title: 'SYNTH: think, build, evolve', description: 'Free AI assistant that reads images, plus a web app builder.' };
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#05070f' };
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function RootLayout({ children }) {
  // The owner keeps full access while maintenance is on.
  let owner = false;
  try { owner = await isOwnerSession(); } catch { owner = false; }
  // Fail open: a store problem returns the off default and children render.
  const active = await activeMaintenanceForVisitor(owner).catch(() => null);
  if (active) {
    return (
      <html lang="en" className={`${head.variable} ${body.variable}`}><body>
        <div dangerouslySetInnerHTML={{ __html: renderMaintenanceHtml(active.setting) }} />
      </body></html>
    );
  }
  return (<html lang="en" className={`${head.variable} ${body.variable}`}><body><MaintenanceWarning />{children}</body></html>);
}
