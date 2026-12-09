import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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

  useEffect(() => {
    document.title = 'Log in - GameVault';
  }, []);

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
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">Special page</span>
          <Link to="/" className="mw-tab-link">
            Main Page
          </Link>
        </div>

        <h1 className="mw-article-title">Log in</h1>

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

  useEffect(() => {
    document.title = 'Create account - GameVault';
  }, []);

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
      const data = await register(trimmedUsername, trimmedEmail, password);
      navigate('/verify-email', {
        state: { devPreviewCode: data?.devPreviewCode || '' },
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">Special page</span>
          <Link to="/" className="mw-tab-link">
            Main Page
          </Link>
        </div>

        <h1 className="mw-article-title">Create account</h1>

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

export function VerifyEmailPage({ games, genres }) {
  const { user, authLoading, verifyEmail, resendVerificationCode } = useAuth();
  const location = useLocation();
  const [devCode, setDevCode] = useState(() => location.state?.devPreviewCode || '');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    document.title = 'Verify email - GameVault';
  }, []);

  useEffect(() => {
    if (location.state?.devPreviewCode) {
      setDevCode(location.state.devPreviewCode);
    }
  }, [location.state?.devPreviewCode]);

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmedCode = code.trim();
    if (!/^\d{6}$/.test(trimmedCode)) {
      setError('A 6-digit verification code is required.');
      return;
    }

    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await verifyEmail(trimmedCode);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setError('');
    setNotice('');
    setResending(true);
    try {
      const data = await resendVerificationCode();
      if (data?.devPreviewCode) {
        setDevCode(data.devPreviewCode);
      }
      setNotice(data?.message || 'Verification code sent.');
    } catch (err) {
      setError(err.message);
    } finally {
      setResending(false);
    }
  }

  if (authLoading) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main id="main-content" className="mw-sheet">
          <div className="mw-empty-state">Checking session...</div>
        </main>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main id="main-content" className="mw-sheet">
          <div className="mw-tabs">
            <span className="mw-tab active">Special page</span>
            <Link to="/" className="mw-tab-link">
              Main Page
            </Link>
          </div>
          <h1 className="mw-article-title">Verify email</h1>
          <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>
          <div className="mw-message-box mw-notice-box">
            <p>You must be logged in to verify your email address.</p>
            <p>
              <Link to="/login">Log in</Link> or <Link to="/register">create an account</Link> to
              continue.
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (user.isVerified) {
    return (
      <div className="mw-frame">
        <WikiSidebar games={games} genres={genres} activeGenre="all" />
        <main id="main-content" className="mw-sheet">
          <div className="mw-tabs">
            <span className="mw-tab active">Special page</span>
            <Link to="/" className="mw-tab-link">
              Main Page
            </Link>
          </div>
          <h1 className="mw-article-title">Verify email</h1>
          <p className="mw-tagline-sub">From GameVault, the free video game encyclopedia</p>
          <div className="mw-message-box mw-notice-box" role="status">
            <p>Your email address is verified.</p>
            <p>
              <Link to="/">Return to Main Page</Link> or{' '}
              <Link to="/games/new">create a new article</Link>.
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="mw-frame">
      <WikiSidebar games={games} genres={genres} activeGenre="all" />
      <main id="main-content" className="mw-sheet">
        <div className="mw-tabs">
          <span className="mw-tab active">Special page</span>
          <Link to="/" className="mw-tab-link">
            Main Page
          </Link>
        </div>

        <h1 className="mw-article-title">Verify email</h1>
        <p className="mw-tagline-sub">
          Enter the 6-digit verification code sent to {user.email}.
        </p>

        {devCode && (
          <div className="mw-message-box mw-notice-box" role="status">
            Development preview code: <code>{devCode}</code> (SMTP is not configured).
          </div>
        )}

        {notice && (
          <div className="mw-message-box mw-notice-box" role="status">
            {notice}
          </div>
        )}

        <form className="mw-form" onSubmit={handleSubmit} noValidate>
          {error && (
            <div className="mw-message-box mw-error-box" role="alert">
              {error}
            </div>
          )}

          <div className="mw-form-field">
            <label htmlFor="verify-code">Verification code</label>
            <input
              id="verify-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="6-digit code"
              autoComplete="one-time-code"
            />
          </div>

          <div className="mw-form-actions">
            <button
              type="submit"
              className="mw-button mw-button-primary"
              disabled={submitting || resending}
            >
              {submitting ? 'Verifying...' : 'Verify email'}
            </button>
            <button
              type="button"
              className="mw-button"
              disabled={submitting || resending}
              onClick={handleResend}
            >
              {resending ? 'Sending...' : 'Resend code'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
