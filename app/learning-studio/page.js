import Admin from '../../components/Admin';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'SYNTH Learning Studio',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <Admin />;
}
