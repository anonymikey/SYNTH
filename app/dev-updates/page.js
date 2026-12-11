import Link from 'next/link';
import { updates, formatDate } from './data';
import CapabilityBanner from '../../components/CapabilityBanner';
import SubscribeForm from '../../components/SubscribeForm';
import { GitHubUpdateVideoPlayer, GitHubUpdateReadMore } from '../../components/GitHubUpdateVideo';

// Server component, so it can export metadata. Do not add "use client" to this file.
export const metadata = {
    title: 'Dev updates | SYNTH',
    description: 'What is new in SYNTH: features, fixes and the thinking behind them.',
};

export default function DevUpdatesPage() {
    // Public list: hide draft / coming-next entries (published: false).
    const visible = updates.filter((u) => u.published);
    return (
        <>
            <section className="du-hero">
                <p className="du-eyebrow">Dev updates</p>
                <h1>What we are building</h1>
                <p className="du-lead">Features, fixes and the thinking behind them, newest first.</p>
            </section>
            <div className="du-subscribe"><SubscribeForm variant="updates" /></div>
            <div className="du-feature-banner"><CapabilityBanner variant="updates" /></div>
            <section className="du-grid" aria-label="Updates">
                {visible.map((u) => (
                    <article key={u.slug} className="du-card">
                        <div className="du-meta">
                            <time dateTime={u.date}>{formatDate(u.date)}</time>
                            <ul className="du-tags">{u.tags.map((t) => <li key={t}>{t}</li>)}</ul>
                        </div>
                        <h2>{u.title}</h2>
                        <p>{u.summary}</p>
                        {u.slug === 'synthcode-github-repository-workflow' && <GitHubUpdateVideoPlayer className="gh-update-card-player" />}
                        {u.slug === 'synthcode-github-repository-workflow'
                            ? <GitHubUpdateReadMore href={`/dev-updates/${u.slug}`} />
                            : <Link href={`/dev-updates/${u.slug}`} className="du-btn">Read more <span aria-hidden="true">→</span></Link>}
                    </article>
                ))}
            </section>
        </>
    );
}
