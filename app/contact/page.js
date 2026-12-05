import Link from 'next/link';
import ContactForm from '../../components/ContactForm';

export const metadata = {
  title: 'Contact | SYNTH',
  description: 'Send a message to the SYNTH team: questions, bug reports, or feedback.',
};

export default function ContactPage() {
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
          <Link href="/" className="du-back"><span aria-hidden="true">←</span> SYNTH home</Link>
          <p className="du-eyebrow">Contact</p>
          <h1>Talk to us</h1>
          <p className="du-lead">Questions, bug reports, or something you would like SYNTH to do. Your message goes straight to the team&apos;s inbox.</p>
          <div className="contact-panel">
            <ContactForm />
            <p className="contact-alt">
              Prefer email? Write to <a href="mailto:anonymiketech@gmail.com">anonymiketech@gmail.com</a>.
              For planned work and fixes, see <Link href="/dev-updates">Dev updates</Link>; for live service signals, see <Link href="/status">Status</Link>.
            </p>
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
          <Link href="/contact">Contact</Link>
        </nav>
      </footer>
    </div>
  );
}
