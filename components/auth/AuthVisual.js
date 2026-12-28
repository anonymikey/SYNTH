const SHOTS = [
  { src: '/synth-banner-landing.webp', label: 'SYNTH', className: 'auth-shot-1' },
  { src: '/synth-banner-assistant.webp', label: 'SYNTH ASSISTANT', className: 'auth-shot-2' },
  { src: '/synth-banner-builder.webp', label: 'SYNTHCODE', className: 'auth-shot-3' },
  { src: '/synth-banner-updates.webp', label: 'UPDATES', className: 'auth-shot-4' },
];

export default function AuthVisual({ kicker, title, subtitle }) {
  return (
    <section className="auth-visual">
      <ul className="auth-collage" aria-label="SYNTH product previews">
        {SHOTS.map((shot, index) => (
          <li className={`auth-shot ${shot.className}`} key={shot.src}>
            <img
              src={shot.src}
              alt=""
              width="960"
              height="410"
              loading={index === 0 ? 'eager' : 'lazy'}
              decoding="async"
            />
            <span className="auth-shot-label">{shot.label}</span>
          </li>
        ))}
      </ul>
      <div className="auth-intro">
        <p className="auth-kicker">{kicker}</p>
        <h1>{title}</h1>
        <p className="auth-sub">{subtitle}</p>
        <ul className="auth-points">
          <li><i aria-hidden="true" />Open SYNTH ASSISTANT and SYNTHCODE from one account.</li>
          <li><i aria-hidden="true" />Use a password or a one-time email code.</li>
          <li><i aria-hidden="true" />Return to the exact workspace tab you asked for.</li>
        </ul>
        <div className="auth-progress" aria-hidden="true"><i /><i /><i /><i /></div>
      </div>
    </section>
  );
}
