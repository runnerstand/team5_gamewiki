import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import WikiSidebar from '../components/WikiSidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function LoginPage({ games, genres }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!isValidEmail(trimmedEmail)) {
      setError('Valid email is required.');
      return;
    }
    if (!password) {
      setError('Password is required.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await login(trimmedEmail, password);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">Special page</span>
          <Link to="/" className="mw-tab-link">
            Main Page
          </Link>
        </div>

        <h1 className="mw-article-title">Log in</h1>
        <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>

        <form className="mw-form" onSubmit={handleSubmit} noValidate>
          {error && (
            <div className="mw-message-box mw-error-box" role="alert">
              {error}
            </div>
          )}

          <div className="mw-form-field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </div>

          <div className="mw-form-field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
            />
          </div>

          <div className="mw-form-actions">
            <button type="submit" className="mw-button mw-button-primary" disabled={submitting}>
              {submitting ? 'Logging in...' : 'Log in'}
            </button>
            <span className="mw-form-hint">
              Don&apos;t have an account? <Link to="/register">Create account</Link>
            </span>
          </div>
        </form>

        <div className="mw-demo-hint">
          <strong>Seeded test accounts:</strong> Admin <code>archivist@gamevault.local</code> /{' '}
          <code>archivist123</code> &middot; Contributor <code>player1@gamevault.local</code> /{' '}
          <code>player123</code>
        </div>
      </main>
    </div>
  );
}

export function RegisterPage({ games, genres }) {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();

    if (trimmedUsername.length < 3 || trimmedUsername.length > 30) {
      setError('Username must be between 3 and 30 characters.');
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setError('Valid email is required.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await register(trimmedUsername, trimmedEmail, password);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">Special page</span>
          <Link to="/" className="mw-tab-link">
            Main Page
          </Link>
        </div>

        <h1 className="mw-article-title">Create account</h1>
        <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>

        <form className="mw-form" onSubmit={handleSubmit} noValidate>
          {error && (
            <div className="mw-message-box mw-error-box" role="alert">
              {error}
            </div>
          )}

          <div className="mw-form-field">
            <label htmlFor="reg-username">Username (3 to 30 characters)</label>
            <input
              id="reg-username"
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Choose a contributor username"
              autoComplete="username"
            />
          </div>

          <div className="mw-form-field">
            <label htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </div>

          <div className="mw-form-field">
            <label htmlFor="reg-password">Password (minimum 6 characters)</label>
            <input
              id="reg-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Create a password"
              autoComplete="new-password"
            />
          </div>

          <div className="mw-form-actions">
            <button type="submit" className="mw-button mw-button-primary" disabled={submitting}>
              {submitting ? 'Creating account...' : 'Create your account'}
            </button>
            <span className="mw-form-hint">
              Already have an account? <Link to="/login">Log in</Link>
            </span>
          </div>
        </form>
      </main>
    </div>
  );
}
