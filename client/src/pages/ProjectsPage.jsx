import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiKeyDialog } from '../components/ApiKeyDialog.jsx';
import { Empty, ErrorState, QueryState } from '../components/States.jsx';
import { useCreateProject, useProjects } from '../hooks/queries.js';
import { formatNumber, timeAgo } from '../lib/format.js';

function ProjectGrid({ list }) {
  if (list.length === 0) {
    return (
      <Empty title="No projects yet">
        Create one above, or run <code>npm run seed</code> for a demo project.
      </Empty>
    );
  }
  return (
    <div className="project-grid">
      {list.map((p) => (
        <Link key={p.id} to={`/projects/${p.id}`} className="card project-card">
          <h2>{p.name}</h2>
          <div className="muted">
            Key <code>{p.apiKeyPrefix}…</code>
          </div>
          <div className="project-meta">
            <span>{formatNumber(p.stats.totalLines)} lines</span>
            <span>last event {timeAgo(p.stats.lastEventAt)}</span>
          </div>
        </Link>
      ))}
    </div>
  );
}

/** Project list plus "create project", which reveals the new API key once. */
export function ProjectsPage() {
  const projects = useProjects();
  const create = useCreateProject();
  const [name, setName] = useState('');
  const [created, setCreated] = useState(null);

  const onCreate = (e) => {
    e.preventDefault();
    // Errors are shown from create.error; mutate() (not mutateAsync) never rejects.
    create.mutate(
      { name },
      {
        onSuccess: (result) => {
          setName('');
          setCreated(result);
        },
      },
    );
  };

  return (
    <>
      <div className="page-head">
        <h1>Projects</h1>
        <form className="inline-form" onSubmit={onCreate}>
          <input
            placeholder="New project name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="New project name"
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!name.trim() || create.isPending}
          >
            Create project
          </button>
        </form>
      </div>
      {create.isError && <ErrorState error={create.error} />}
      <QueryState query={projects}>
        {({ projects: list }) => <ProjectGrid list={list} />}
      </QueryState>
      <ApiKeyDialog
        apiKey={created?.apiKey}
        projectName={created?.project.name}
        onClose={() => setCreated(null)}
      />
    </>
  );
}
