import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { ApiKeyDialog, curlCommand } from '../components/ApiKeyDialog.jsx';
import { ErrorState } from '../components/States.jsx';
import { useDeleteProject, useRotateKey, useUpdateProject } from '../hooks/queries.js';

const NUMBER_FIELDS = [
  [
    'similarity',
    'Similarity threshold',
    0.1,
    1,
    0.05,
    'Higher = stricter matching, more templates',
  ],
  ['depth', 'Tree depth', 3, 8, 1, 'Prefix tokens used for routing = depth − 2'],
  ['maxChildren', 'Max children per node', 10, 1000, 1, 'Extra branches go to the wildcard child'],
  ['retentionDays', 'Retention (days)', 1, 90, 1, 'Applies to newly ingested events'],
];

function MiningSettings({ project }) {
  const update = useUpdateProject(project.id);
  const [form, setForm] = useState({ name: project.name, ...project.settings });
  const fieldErrors = update.error?.fieldErrors?.() ?? {};
  const onSubmit = (e) => {
    e.preventDefault();
    // The API schema is strict: send exactly the editable keys.
    const settings = Object.fromEntries(NUMBER_FIELDS.map(([key]) => [key, form[key]]));
    update.mutate({ name: form.name, settings: { ...settings, redactPII: form.redactPII } });
  };
  return (
    <form className="card settings-form" onSubmit={onSubmit}>
      <h2>Project</h2>
      <label className="field">
        <span>Name</span>
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </label>
      {NUMBER_FIELDS.map(([key, label, min, max, step, hint]) => (
        <label key={key} className="field">
          <span>{label}</span>
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={form[key]}
            onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })}
          />
          <small className={fieldErrors[`settings.${key}`] ? 'field-error' : 'muted'}>
            {fieldErrors[`settings.${key}`] ?? hint}
          </small>
        </label>
      ))}
      <label className="checkbox">
        <input
          type="checkbox"
          checked={form.redactPII}
          onChange={(e) => setForm({ ...form, redactPII: e.target.checked })}
        />
        Redact emails, card numbers and IPs before storing lines
      </label>
      {update.isError && !Object.keys(fieldErrors).length && <ErrorState error={update.error} />}
      <button type="submit" className="btn btn-primary" disabled={update.isPending}>
        {update.isSuccess && !update.isPending ? 'Saved' : 'Save settings'}
      </button>
    </form>
  );
}

function ApiKeySection({ project }) {
  const rotate = useRotateKey(project.id);
  const [revealed, setRevealed] = useState(null);
  const onRotate = () => {
    if (!window.confirm('Rotate the key? The current key stops working immediately.')) return;
    rotate.mutate(undefined, { onSuccess: (result) => setRevealed(result.apiKey) });
  };
  return (
    <section className="card">
      <h2>API key</h2>
      <p>
        Current key starts with <code>{project.apiKeyPrefix}…</code>. Only a hash is stored, so the
        full key cannot be shown again; rotate it to get a new one.
      </p>
      <pre className="snippet">{curlCommand(`${project.apiKeyPrefix}…`)}</pre>
      {rotate.isError && <ErrorState error={rotate.error} />}
      <button type="button" className="btn" onClick={onRotate} disabled={rotate.isPending}>
        Rotate key
      </button>
      <ApiKeyDialog
        apiKey={revealed}
        projectName={project.name}
        onClose={() => setRevealed(null)}
      />
    </section>
  );
}

function DangerZone({ project }) {
  const remove = useDeleteProject();
  const navigate = useNavigate();
  const onDelete = () => {
    if (!window.confirm(`Delete "${project.name}" and all its logs? This cannot be undone.`))
      return;
    remove.mutate(project.id, { onSuccess: () => navigate('/projects') });
  };
  return (
    <section className="card danger">
      <h2>Delete project</h2>
      <p>Removes the project, its templates, events and anomalies.</p>
      {remove.isError && <ErrorState error={remove.error} />}
      <button
        type="button"
        className="btn btn-danger"
        onClick={onDelete}
        disabled={remove.isPending}
      >
        Delete project
      </button>
    </section>
  );
}

/** Project settings: mining parameters, API key rotation, deletion. */
export function SettingsPage() {
  const { project } = useOutletContext();
  return (
    <div className="settings">
      <MiningSettings project={project} />
      <div>
        <ApiKeySection project={project} />
        <DangerZone project={project} />
      </div>
    </div>
  );
}
