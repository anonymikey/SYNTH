import Link from 'next/link';
import { notFound } from 'next/navigation';
import { updates, getUpdate, formatDate } from '../data';
import { GitHubUpdateVideoPlayer } from '../../../components/GitHubUpdateVideo';

// Server component: it reads the slug from the URL and renders one update. Do not add "use client" to this file.
export function generateStaticParams() {
    return updates.filter((u) => u.published).map((u) => ({ slug: u.slug }));
}

export async function generateMetadata({ params }) {
    const { slug } = await params;
    const u = getUpdate(slug);
    if (!u || !u.published) return { title: 'Update not found | SYNTH' };
    return { title: `${u.title} | SYNTH dev updates`, description: u.summary };
}

export default async function DevUpdatePage({ params }) {
    const { slug } = await params;
    const u = getUpdate(slug);
    if (!u || !u.published) notFound();

    const visible = updates.filter((x) => x.published);
    const i = visible.indexOf(u);
    const newer = visible[i - 1], older = visible[i + 1];
    return (
        <article className="du-article">
            <Link href="/dev-updates" className="du-back"><span aria-hidden="true">←</span> All updates</Link>
            <div className="du-meta">
                <time dateTime={u.date}>{formatDate(u.date)}</time>
                <ul className="du-tags">{u.tags.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
            <h1>{u.title}</h1>
            <p className="du-lead">{u.summary}</p>
            {u.slug === 'synthcode-github-repository-workflow' && (
                <section className="gh-update-article-video" aria-label="GitHub in SYNTHCODE video walkthrough">
                    <p>Watch the walkthrough</p>
                    <GitHubUpdateVideoPlayer />
                </section>
            )}
            {u.slug !== 'synthcode-github-repository-workflow' && u.video && (
                <section className="gh-update-article-video" aria-label="Video walkthrough">
                    <p>Watch the walkthrough</p>
                    <div className="gh-update-video">
                        <video controls playsInline preload="metadata" muted autoPlay loop poster={u.poster || undefined} aria-label={u.videoLabel || u.title} src={u.video} />
                    </div>
                </section>
            )}
            <div className="du-body">{u.details.map((p, k) => <p key={k}>{p}</p>)}</div>
            <nav className="du-pager" aria-label="More updates">
                {newer ? <Link href={`/dev-updates/${newer.slug}`}><small>Newer</small><span>{newer.title}</span></Link> : <span />}
                {older ? <Link href={`/dev-updates/${older.slug}`} className="next"><small>Older</small><span>{older.title}</span></Link> : <span />}
            </nav>
        </article>
    );
}
