import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SeverityBadge, TypeBadge } from '../components/Badges.jsx';
import { Empty, ErrorState, QueryState } from '../components/States.jsx';
import { TemplateText } from '../components/TemplateText.jsx';
import { useAnomalies, useUpdateAnomaly } from '../hooks/queries.js';
import { formatDateTime, formatNumber, timeAgo } from '../lib/format.js';

const FILTERS = [
  ['open', 'Open'],
  ['acknowledged', 'Acknowledged'],
  ['resolved', 'Resolved'],
  ['', 'All'],
];

function describe(a) {
  if (a.type === 'spike') {
    const ratio = a.details.ratio === null ? 'from silence' : `${a.details.ratio}× baseline`;
    return `${formatNumber(a.details.count)} lines in the minute of ${formatDateTime(a.details.bucketStart)} (baseline ${a.details.baseline}/min, ${ratio})`;
  }
  return `First seen ${formatDateTime(a.details.firstSeen)}`;
}

function Actions({ anomaly, onChange, busy }) {
  const next =
    anomaly.status === 'open'
      ? [
          ['acknowledged', 'Acknowledge'],
          ['resolved', 'Resolve'],
        ]
      : anomaly.status === 'acknowledged'
        ? [['resolved', 'Resolve']]
        : [['open', 'Reopen']];
  return next.map(([status, label]) => (
    <button
      key={status}
      type="button"
      className="btn btn-small"
      disabled={busy}
      onClick={() => onChange(anomaly.id, status)}
    >
      {label}
    </button>
  ));
}

/** Anomaly inbox: new patterns and spikes, with acknowledge / resolve. */
export function AnomaliesPage() {
  const { projectId } = useParams();
  const [status, setStatus] = useState('open');
  const anomalies = useAnomalies(projectId, { status, limit: 100 });
  const update = useUpdateAnomaly(projectId);
  const onChange = (aid, next) => update.mutate({ aid, status: next });

  return (
    <section className="card">
      <div className="section-head">
        <h2>Anomalies</h2>
        <div className="segmented" role="group" aria-label="Status filter">
          {FILTERS.map(([value, label]) => (
            <button
              key={label}
              type="button"
              className={status === value ? 'active' : ''}
              onClick={() => setStatus(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {update.isError && <ErrorState error={update.error} />}
      <QueryState query={anomalies}>
        {({ items }) =>
          items.length === 0 ? (
            <Empty title="Nothing here">
              New patterns and spikes appear here automatically (checked every minute).
            </Empty>
          ) : (
            <ul className="anomaly-list">
              {items.map((a) => (
                <li key={a.id} className={`anomaly status-${a.status}`}>
                  <div className="anomaly-head">
                    <TypeBadge type={a.type} />
                    <SeverityBadge severity={a.severity} />
                    <span className="muted">{timeAgo(a.detectedAt)}</span>
                    <span className="spacer" />
                    <Actions anomaly={a} onChange={onChange} busy={update.isPending} />
                  </div>
                  <Link
                    to={`/projects/${projectId}/templates/${a.templateId}`}
                    className="template-link"
                  >
                    <TemplateText text={a.details.template} />
                  </Link>
                  <div className="muted">{describe(a)}</div>
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
    </section>
  );
}
