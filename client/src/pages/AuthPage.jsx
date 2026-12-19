import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ErrorState } from '../components/States.jsx';
import { useAuth } from '../hooks/useAuth.jsx';

/** Form state and submit for login/register; returns to the page the user came from. */
function useAuthForm(isRegister) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '', name: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await (isRegister ? register(form) : login({ email: form.email, password: form.password }));
      navigate(location.state?.from ?? '/projects', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return { form, error, busy, onChange, onSubmit, fieldErrors: error?.fieldErrors?.() ?? {} };
}

/** Login and register share one form; `mode` decides the fields and the call. */
export function AuthPage({ mode }) {
  const isRegister = mode === 'register';
  const { user } = useAuth();
  const location = useLocation();
  const { form, error, busy, onChange, onSubmit, fieldErrors } = useAuthForm(isRegister);

  if (user) return <Navigate to={location.state?.from ?? '/projects'} replace />;

  return (
    <div className="auth">
      <form className="card auth-card" onSubmit={onSubmit} noValidate>
        <div className="brand brand-large">
          Log<span>Sift</span>
        </div>
        <h1>{isRegister ? 'Create an account' : 'Sign in'}</h1>
        {isRegister && (
          <Field
            label="Name"
            name="name"
            value={form.name}
            onChange={onChange}
            error={fieldErrors.name}
          />
        )}
        <Field
          label="Email"
          name="email"
          type="email"
          value={form.email}
          onChange={onChange}
          error={fieldErrors.email}
        />
        <Field
          label="Password"
          name="password"
          type="password"
          value={form.password}
          onChange={onChange}
          error={fieldErrors.password}
          hint={isRegister ? 'At least 8 characters' : undefined}
        />
        {error && !Object.keys(fieldErrors).length && <ErrorState error={error} />}
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
        </button>
        <p className="muted center">
          {isRegister ? 'Already have an account? ' : 'New to LogSift? '}
          <Link to={isRegister ? '/login' : '/register'}>
            {isRegister ? 'Sign in' : 'Create one'}
          </Link>
        </p>
      </form>
    </div>
  );
}

function Field({ label, name, type = 'text', value, onChange, error, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        aria-invalid={Boolean(error)}
      />
      {error ? (
        <small className="field-error">{error}</small>
      ) : (
        hint && <small className="muted">{hint}</small>
      )}
    </label>
  );
}
