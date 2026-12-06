'use client';
import { useEffect, useState } from 'react';

const STAGES = {
  create: ['Reading your description', 'Composing the scene', 'Painting light and colour', 'Refining the details', 'Finishing the image'],
  edit: ['Reading your change', 'Keeping what already works', 'Applying the edit', 'Refining the details', 'Finishing the image'],
  regenerate: ['Rereading your prompt', 'Exploring a new composition', 'Painting light and colour', 'Refining the details', 'Finishing the image'],
};
const HEADLINE = { create: 'Creating your image', edit: 'Editing your image', regenerate: 'Trying another take' };
const STAGE_SECONDS = 5;

export default function ImageProgress({ prompt = '', action = 'create' }) {
  const stages = STAGES[action] || STAGES.create;
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setElapsed((seconds) => seconds + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const stage = Math.min(stages.length - 1, Math.floor(elapsed / STAGE_SECONDS));
  const line = elapsed >= 40 ? 'Still working — detailed images can take a little longer.' : stages[stage];
  const subject = String(prompt || '').replace(/\s+/g, ' ').trim();
  const shown = subject.length > 120 ? `${subject.slice(0, 119).trimEnd()}…` : subject;

  return (
    <div className="img-progress" aria-busy="true">
      <div className="img-skeleton" aria-hidden="true" />
      <div className="img-progress-body">
        <div className="img-progress-head">
          <span className="img-orb" aria-hidden="true" />
          <h4>{HEADLINE[action] || HEADLINE.create}</h4>
        </div>
        {shown && <p className="img-progress-prompt">“{shown}”</p>}
        <p className="img-progress-stage" role="status" aria-live="polite"><span className="img-stage-dot" aria-hidden="true" />{line}</p>
        <div className="img-stage-track" aria-hidden="true"><span className="img-stage-fill" /></div>
        {elapsed > 0 && <p className="img-progress-foot">SYNTH Image Master · {elapsed}s elapsed · you can stop at any time</p>}
      </div>
    </div>
  );
}
