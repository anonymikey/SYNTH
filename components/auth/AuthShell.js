import Link from 'next/link';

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
        <section className="auth-intro">
          <p className="auth-kicker">{kicker}</p>
          <h1>{title}</h1>
          <p className="auth-sub">{subtitle}</p>
          <ul className="auth-points">
            <li><i aria-hidden="true" />Open SYNTH ASSISTANT and SYNTHCODE from one account.</li>
            <li><i aria-hidden="true" />Use a password or a one-time email code.</li>
            <li><i aria-hidden="true" />Return to the exact workspace tab you asked for.</li>
          </ul>
        </section>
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
