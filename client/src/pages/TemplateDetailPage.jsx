import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { LevelBadge, LevelCounts } from '../components/Badges.jsx';
import { StatCards } from '../components/StatCards.jsx';
import { ErrorState, QueryState } from '../components/States.jsx';
import { TemplateText } from '../components/TemplateText.jsx';
import { RangePicker, TimelineChart } from '../components/TimelineChart.jsx';
import { useTemplate, useTemplateEvents, useTimeline } from '../hooks/queries.js';
import { formatDateTime, formatNumber, timeAgo } from '../lib/format.js';

/** Raw line with the extracted parameter values highlighted. */
function EventLine({ event }) {
  const values = new Set(event.params.map((p) => p.value));
  return (
    <span className="raw">
      {event.raw.split(' ').map((token, i) => (
        <span key={i} className={values.has(token) ? 'param' : undefined}>
          {i > 0 && ' '}
          {token}
        </span>
      ))}
    </span>
  );
}

function RecentEvents({ projectId, tid }) {
  const events = useTemplateEvents(projectId, tid);
  if (events.isPending) return <div className="muted">Loading events…</div>;
  if (events.isError) return <ErrorState error={events.error} onRetry={() => events.refetch()} />;
  const items = events.data.pages.flatMap((page) => page.items);
  return (
    <>
      <ul className="event-list">
        {items.map((e) => (
          <li key={e.id}>
            <span className="nowrap muted">{formatDateTime(e.ts)}</span>
            <LevelBadge level={e.level} />
            <EventLine event={e} />
          </li>
        ))}
      </ul>
      {events.hasNextPage && (
        <button
          type="button"
          className="btn"
          onClick={() => events.fetchNextPage()}
          disabled={events.isFetchingNextPage}
        >
          {events.isFetchingNextPage ? 'Loading…' : 'Load older events'}
        </button>
      )}
    </>
  );
}

/** One template: its text, counts, chart over time and recent raw lines. */
export function TemplateDetailPage() {
  const { projectId, tid } = useParams();
  const [range, setRange] = useState('6h');
  const template = useTemplate(projectId, tid);
  const timeline = useTimeline(projectId, tid, range);
  return (
    <QueryState query={template}>
      {({ template: t }) => (
        <>
          <Link to={`/projects/${projectId}/templates`} className="back">
            ← All templates
          </Link>
          <section className="card">
            <h2 className="template-title">
              <TemplateText text={t.text} />
            </h2>
            <LevelCounts counts={t.levelCounts} />
          </section>
          <StatCards
            items={[
              { label: 'Lines', value: formatNumber(t.count) },
              {
                label: 'First seen',
                value: timeAgo(t.firstSeen),
                hint: formatDateTime(t.firstSeen),
              },
              { label: 'Last seen', value: timeAgo(t.lastSeen), hint: formatDateTime(t.lastSeen) },
            ]}
          />
          <section className="card">
            <div className="section-head">
              <h2>Occurrences</h2>
              <RangePicker value={range} onChange={setRange} />
            </div>
            {timeline.data && <TimelineChart points={timeline.data.points} />}
            {timeline.isError && <ErrorState error={timeline.error} />}
          </section>
          <section className="card">
            <h2>Recent events</h2>
            <RecentEvents projectId={projectId} tid={tid} />
          </section>
        </>
      )}
    </QueryState>
  );
}
