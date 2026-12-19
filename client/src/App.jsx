import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout, ProjectLayout, RequireAuth } from './components/Layout.jsx';
import { Empty } from './components/States.jsx';
import { AnomaliesPage } from './pages/AnomaliesPage.jsx';
import { AuthPage } from './pages/AuthPage.jsx';
import { OverviewPage } from './pages/OverviewPage.jsx';
import { PlaygroundPage } from './pages/PlaygroundPage.jsx';
import { ProjectsPage } from './pages/ProjectsPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { TemplateDetailPage } from './pages/TemplateDetailPage.jsx';
import { TemplatesPage } from './pages/TemplatesPage.jsx';

/** Route table. Everything except login/register requires a signed-in user. */
export function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route path="/" element={<Navigate to="/projects" replace />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/playground" element={<PlaygroundPage />} />
        <Route path="/projects/:projectId" element={<ProjectLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="templates" element={<TemplatesPage />} />
          <Route path="templates/:tid" element={<TemplateDetailPage />} />
          <Route path="anomalies" element={<AnomaliesPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route
          path="*"
          element={
            <Empty title="Page not found">
              <Link to="/projects">Back to projects</Link>
            </Empty>
          }
        />
      </Route>
    </Routes>
  );
}
