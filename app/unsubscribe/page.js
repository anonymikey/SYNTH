import Link from 'next/link';
import UnsubscribeForm from '../../components/UnsubscribeForm';

export const metadata = {
  title: 'Unsubscribe | SYNTH',
  description: 'Stop receiving SYNTH status and Dev update emails.',
  robots: { index: false, follow: false },
};

export default async function UnsubscribePage({ searchParams }) {
  const params = await searchParams;
  const token = typeof params?.token === 'string' ? params.token : '';
  return (
    <div className="du">
      <header className="du-nav">
        <Link href="/" className="du-logo"><img src="/logo-mark.png" alt="" width="36" height="36" /><span>SYNTH</span></Link>
        <nav className="du-links" aria-label="Main">
          <Link href="/">Home</Link>
          <Link href="/dev-updates">Dev updates</Link>
          <Link href="/status">Status</Link>
          <Link href="/app" className="du-cta">Open workspace</Link>
        </nav>
      </header>
      <main className="du-main">
        <article className="du-article contact-article">
          <p className="du-eyebrow">Email preferences</p>
          <h1>Unsubscribe</h1>
          <p className="du-lead">Confirm below and we will stop sending SYNTH status and Dev update emails to this address.</p>
          <div className="contact-panel">
            <UnsubscribeForm token={token} />
          </div>
        </article>
      </main>
      <footer className="du-foot">
        <Link href="/" className="du-logo"><img src="/logo-mark.png" alt="" width="30" height="30" /><span>SYNTH</span></Link>
        <p>Think. Build. Evolve.</p>
        <nav aria-label="Footer">
          <Link href="/">Home</Link>
          <Link href="/dev-updates">Dev updates</Link>
          <Link href="/status">Status</Link>
        </nav>
      </footer>
    </div>
  );
}
