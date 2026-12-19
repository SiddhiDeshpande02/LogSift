import { Link, NavLink, Navigate, Outlet, useLocation, useParams } from 'react-router-dom';
import { useAnomalies, useProject } from '../hooks/queries.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { ErrorState, Loading } from './States.jsx';

/** Top bar + page body for signed-in screens. */
export function AppLayout() {
  const { user, logout } = useAuth();
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/projects" className="brand">
          Log<span>Sift</span>
        </Link>
        <nav className="topnav">
          <NavLink to="/projects">Projects</NavLink>
          <NavLink to="/playground">Playground</NavLink>
        </nav>
        <div className="user">
          <span className="muted">{user?.email}</span>
          <button type="button" className="btn btn-small" onClick={logout}>
            Log out
          </button>
        </div>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  );
}

/** Redirects to /login when signed out; waits while a stored token is being checked. */
export function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading label="Checking session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

/** Project header with tabs; the Anomalies tab shows the number of open anomalies. */
export function ProjectLayout() {
  const { projectId } = useParams();
  const project = useProject(projectId);
  const openAnomalies = useAnomalies(projectId, { status: 'open', limit: 1 });
  if (project.isPending) return <Loading />;
  if (project.isError)
    return <ErrorState error={project.error} onRetry={() => project.refetch()} />;
  const open = openAnomalies.data?.open ?? 0;
  const base = `/projects/${projectId}`;
  return (
    <>
      <div className="project-head">
        <h1>{project.data.project.name}</h1>
        <nav className="tabs">
          <NavLink to={base} end>
            Overview
          </NavLink>
          <NavLink to={`${base}/templates`}>Templates</NavLink>
          <NavLink to={`${base}/anomalies`}>
            Anomalies
            {open > 0 && <span className="count-badge">{open}</span>}
          </NavLink>
          <NavLink to={`${base}/settings`}>Settings</NavLink>
        </nav>
      </div>
      <Outlet context={{ project: project.data.project }} />
    </>
  );
}
