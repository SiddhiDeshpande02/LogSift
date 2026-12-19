import { useState } from 'react';
import { LevelCounts } from '../components/Badges.jsx';
import { StatCards } from '../components/StatCards.jsx';
import { ErrorState } from '../components/States.jsx';
import { TemplateText } from '../components/TemplateText.jsx';
import { usePreview } from '../hooks/queries.js';
import { formatNumber } from '../lib/format.js';

const EXAMPLE = [
  '2026-12-19T10:00:01Z INFO user 4821 logged in from 10.0.3.7',
  '2026-12-19T10:00:02Z INFO user 17 logged in from 192.168.1.20',
  '2026-12-19T10:00:03Z ERROR payment 9f1c2e7a-0d4b-4c1e-9a55-3b2f7c1d8e90 failed: card declined',
  '2026-12-19T10:00:04Z WARN disk usage at 91% on /dev/sda1',
  '2026-12-19T10:00:05Z INFO user 902 logged in from 10.0.8.1',
  '2026-12-19T10:00:06Z ERROR payment 1b2c3d4e-5f60-4a7b-8c9d-0e1f2a3b4c5d failed: card declined',
  '2026-12-19T10:00:07Z WARN disk usage at 95% on /dev/sdb2',
  '2026-12-19T10:00:08Z INFO order 77812 shipped to Pune via DHL',
  '2026-12-19T10:00:09Z INFO order 77813 shipped to Berlin via UPS',
].join('\n');

/** Paste logs, see templates. Uses the real mining engine; nothing is stored. */
export function PlaygroundPage() {
  const [text, setText] = useState(EXAMPLE);
  const [similarity, setSimilarity] = useState(0.5);
  const preview = usePreview();
  const lines = text.split('\n').filter((line) => line.trim());

  const run = () => preview.mutate({ lines: lines.slice(0, 2000), settings: { similarity } });

  return (
    <>
      <div className="page-head">
        <h1>Playground</h1>
        <span className="muted">Paste up to 2,000 lines. Nothing is stored.</span>
      </div>
      <section className="card">
        <textarea
          className="log-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          aria-label="Log lines"
          rows={12}
        />
        <div className="toolbar">
          <label className="inline-field">
            Similarity
            <input
              type="range"
              min="0.1"
              max="1"
              step="0.05"
              value={similarity}
              onChange={(e) => setSimilarity(Number(e.target.value))}
            />
            <code>{similarity.toFixed(2)}</code>
          </label>
          <span className="spacer" />
          <span className="muted">{formatNumber(lines.length)} lines</span>
          <button
            type="button"
            className="btn btn-primary"
            onClick={run}
            disabled={!lines.length || preview.isPending}
          >
            {preview.isPending ? 'Mining…' : 'Mine templates'}
          </button>
        </div>
      </section>
      {preview.isError && <ErrorState error={preview.error} />}
      {preview.data && <PreviewResults data={preview.data} />}
    </>
  );
}

function PreviewResults({ data }) {
  return (
    <>
      <StatCards
        items={[
          { label: 'Lines', value: formatNumber(data.stats.lines) },
          { label: 'Templates', value: formatNumber(data.stats.templates) },
          { label: 'Compression', value: `${data.stats.compressionRatio}×` },
        ]}
      />
      <section className="card">
        <table className="table">
          <thead>
            <tr>
              <th>Template</th>
              <th className="num">Lines</th>
            </tr>
          </thead>
          <tbody>
            {data.templates.map((t) => (
              <tr key={t.clusterId}>
                <td>
                  <TemplateText text={t.template} />
                  <div className="muted small">e.g. {t.sample}</div>
                  <LevelCounts counts={t.levels} />
                </td>
                <td className="num">{formatNumber(t.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
