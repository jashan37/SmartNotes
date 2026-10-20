import { Mic, ScanText, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import Logo from '../components/Logo.jsx';
import { navigate, safeNext } from '../router.js';

const FEATURES = [
  { Icon: Sparkles, text: 'An AI that writes, researches and draws in your notes' },
  { Icon: ScanText, text: 'Turn photos of handwriting into text' },
  { Icon: Mic, text: 'Dictate notes and talk to the AI' },
];

// Sign in / create an account.
export default function AuthScreen({ mode, next }) {
  const { login, register } = useAuth();
  const isSignup = mode === 'signup';
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const switchTo = (target) => {
    setError(null);
    setFieldErrors({});
    navigate(`/${target}${next ? `?next=${encodeURIComponent(next)}` : ''}`, { replace: true });
  };

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});
    try {
      if (isSignup) await register(form.name, form.email, form.password);
      else await login(form.email, form.password);
      navigate(safeNext(next), { replace: true });
    } catch (err) {
      // Validation errors point at a field ("body.password"); show them next to it.
      const byField = Object.fromEntries((err.details ?? []).map((d) => [d.field?.replace('body.', ''), d.message]));
      setFieldErrors(byField);
      setError(Object.keys(byField).length ? null : err.message);
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-screen">
      <main className="auth-card">
        <div className="auth-brand">
          <a
            href="/"
            className="auth-home"
            aria-label="SmartNotes home"
            onClick={(event) => {
              event.preventDefault();
              navigate('/');
            }}
          >
            <Logo size={56} />
          </a>
          <h1>SmartNotes</h1>
          <p className="auth-tagline">Your notes, with an AI that writes alongside you.</p>
        </div>

        <form className="auth-form" onSubmit={submit} noValidate>
          <h2>{isSignup ? 'Create your account' : 'Sign in'}</h2>

          {isSignup && (
            <label className="field">
              <span>Name</span>
              <input value={form.name} onChange={update('name')} autoComplete="name" required autoFocus />
              {fieldErrors.name && <small className="field-error">{fieldErrors.name}</small>}
            </label>
          )}

          <label className="field">
            <span>Email</span>
            <input
              type="email"
              value={form.email}
              onChange={update('email')}
              autoComplete="email"
              required
              autoFocus={!isSignup}
            />
            {fieldErrors.email && <small className="field-error">{fieldErrors.email}</small>}
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={form.password}
              onChange={update('password')}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              minLength={isSignup ? 8 : undefined}
              required
            />
            {fieldErrors.password && <small className="field-error">{fieldErrors.password}</small>}
            {isSignup && !fieldErrors.password && <small className="field-hint">At least 8 characters</small>}
          </label>

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="auth-submit" disabled={submitting}>
            {submitting ? 'Please wait…' : isSignup ? 'Create Account' : 'Sign In'}
          </button>

          <p className="auth-switch">
            {isSignup ? 'Already have an account?' : 'New to SmartNotes?'}{' '}
            <button type="button" onClick={() => switchTo(isSignup ? 'login' : 'signup')}>
              {isSignup ? 'Sign in' : 'Create an account'}
            </button>
          </p>
        </form>

        <ul className="auth-features">
          {FEATURES.map(({ Icon, text }) => (
            <li key={text}>
              <Icon aria-hidden="true" />
              {text}
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
