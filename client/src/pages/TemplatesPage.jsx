import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Empty, QueryState } from '../components/States.jsx';
import { TemplateTable } from '../components/TemplateTable.jsx';
import { useTemplates } from '../hooks/queries.js';

const LIMIT = 25;
const LEVELS = ['', 'fatal', 'error', 'warn', 'info', 'debug', 'unknown'];

function Pager({ total, page, onPage }) {
  const pages = Math.max(1, Math.ceil(total / LIMIT));
  return (
    <div className="pager">
      <span className="muted">
        {total} templates · page {page} of {pages}
      </span>
      <button type="button" className="btn" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <button
        type="button"
        className="btn"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </div>
  );
}

/** Template explorer: text search, level filter, sortable columns and pagination. */
export function TemplatesPage() {
  const { projectId } = useParams();
  const [params, setParams] = useState({ sort: 'count', order: 'desc', q: '', level: '', page: 1 });
  const templates = useTemplates(projectId, { ...params, limit: LIMIT });
  const update = (patch) => setParams((p) => ({ ...p, page: 1, ...patch }));

  // Clicking the active column flips the order; a new column starts descending.
  const onSort = (sort) =>
    update({ sort, order: params.sort === sort && params.order === 'desc' ? 'asc' : 'desc' });

  return (
    <section className="card">
      <div className="filters">
        <input
          type="search"
          placeholder="Search template text"
          value={params.q}
          onChange={(e) => update({ q: e.target.value })}
          aria-label="Search templates"
        />
        <select
          value={params.level}
          onChange={(e) => update({ level: e.target.value })}
          aria-label="Level"
        >
          {LEVELS.map((level) => (
            <option key={level} value={level}>
              {level ? `Level: ${level}` : 'All levels'}
            </option>
          ))}
        </select>
      </div>
      <QueryState query={templates}>
        {({ items, total, page }) =>
          items.length === 0 ? (
            <Empty title="No templates match">Try a different search or level.</Empty>
          ) : (
            <>
              <TemplateTable
                projectId={projectId}
                templates={items}
                sort={params.sort}
                order={params.order}
                onSort={onSort}
              />
              <Pager
                total={total}
                page={page}
                onPage={(next) => setParams((p) => ({ ...p, page: next }))}
              />
            </>
          )
        }
      </QueryState>
    </section>
  );
}
