import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { StatCards } from '../components/StatCards.jsx';
import { Empty, QueryState } from '../components/States.jsx';
import { TemplateTable } from '../components/TemplateTable.jsx';
import { RangePicker, TimelineChart } from '../components/TimelineChart.jsx';
import { useOverview } from '../hooks/queries.js';
import { formatCompact, formatNumber, formatPercent, timeAgo } from '../lib/format.js';

function cards(data) {
  const { totals, anomalies } = data;
  return [
    {
      label: 'Log lines',
      value: formatCompact(totals.lines),
      hint: `last ${timeAgo(data.lastEventAt)}`,
    },
    {
      label: 'Templates',
      value: formatNumber(totals.templates),
      hint: `${totals.newTemplates24h} new in 24 h`,
    },
    {
      label: 'Compression',
      value: `${formatNumber(totals.compressionRatio)}×`,
      hint: 'lines per template',
    },
    {
      label: 'Error rate',
      value: formatPercent(totals.errorRate),
      hint: `${formatNumber(totals.errorLines)} error lines`,
      tone: totals.errorRate > 0.05 ? 'bad' : undefined,
    },
    {
      label: 'Open anomalies',
      value: formatNumber(anomalies?.open ?? 0),
      tone: anomalies?.open ? 'warn' : undefined,
    },
  ];
}

/** Project overview: headline numbers, volume chart and the 10 biggest templates. */
export function OverviewPage() {
  const { projectId } = useParams();
  const [range, setRange] = useState('6h');
  const overview = useOverview(projectId, range);
  return (
    <QueryState query={overview}>
      {(data) =>
        data.totals.lines === 0 ? (
          <Empty title="No logs yet">
            Send logs with the API key from{' '}
            <Link to={`/projects/${projectId}/settings`}>Settings</Link>.
          </Empty>
        ) : (
          <>
            <StatCards items={cards(data)} />
            <section className="card">
              <div className="section-head">
                <h2>Log volume</h2>
                <RangePicker value={range} onChange={setRange} />
              </div>
              <TimelineChart points={data.volume.points} />
            </section>
            <section className="card">
              <div className="section-head">
                <h2>Top templates</h2>
                <Link to={`/projects/${projectId}/templates`}>All templates →</Link>
              </div>
              <TemplateTable projectId={projectId} templates={data.topTemplates} />
            </section>
          </>
        )
      }
    </QueryState>
  );
}
