import Link from 'next/link';
import AuthVisual from './AuthVisual';

export default function AuthShell({ kicker, title, subtitle, children, footer }) {
  return (
    <div className="auth-page">
      <div className="auth-orb auth-orb-a" aria-hidden="true" />
      <div className="auth-orb auth-orb-b" aria-hidden="true" />
      <header className="auth-top">
        <Link href="/" className="auth-brand" aria-label="SYNTH home">
          <img src="/logo-mark.png" alt="" />
          <span>SYNTH</span>
        </Link>
        <Link href="/" className="auth-home">Back to home</Link>
      </header>
      <main className="auth-main">
        <AuthVisual kicker={kicker} title={title} subtitle={subtitle} />
        <section className="auth-card">
          {children}
          {footer && <div className="auth-card-foot">{footer}</div>}
        </section>
      </main>
      <footer className="auth-foot">
        <span>SYNTH account</span>
        <span>Think. Build. Evolve.</span>
      </footer>
    </div>
  );
}
