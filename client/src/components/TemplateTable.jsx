import { Link } from 'react-router-dom';
import { formatNumber, timeAgo } from '../lib/format.js';
import { LevelCounts } from './Badges.jsx';
import { TemplateText } from './TemplateText.jsx';

const COLUMNS = [
  { key: 'count', label: 'Count' },
  { key: 'lastSeen', label: 'Last seen' },
  { key: 'firstSeen', label: 'First seen' },
];

/** Clickable header that shows and toggles the active sort. */
function SortHeader({ column, sort, order, onSort }) {
  const active = sort === column.key;
  if (!onSort) return <th>{column.label}</th>;
  return (
    <th aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="sort-btn" onClick={() => onSort(column.key)}>
        {column.label}
        {active && <span aria-hidden="true">{order === 'asc' ? ' ▲' : ' ▼'}</span>}
      </button>
    </th>
  );
}

/**
 * Template list. With `onSort` the numeric/time headers become sort buttons; the parent
 * owns the sort state (it is part of the API query).
 */
export function TemplateTable({ projectId, templates, sort, order, onSort }) {
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Template</th>
          {COLUMNS.map((column) => (
            <SortHeader
              key={column.key}
              column={column}
              sort={sort}
              order={order}
              onSort={onSort}
            />
          ))}
        </tr>
      </thead>
      <tbody>
        {templates.map((t) => (
          <tr key={t.id}>
            <td>
              <Link to={`/projects/${projectId}/templates/${t.id}`} className="template-link">
                <TemplateText text={t.text} />
              </Link>
              <div>
                <LevelCounts counts={t.levelCounts} />
              </div>
            </td>
            <td className="num">{formatNumber(t.count)}</td>
            <td className="nowrap">{timeAgo(t.lastSeen)}</td>
            <td className="nowrap">{timeAgo(t.firstSeen)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
