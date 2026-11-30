import React, { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const HEALTH_BADGE_META = {
  checking: {
    className: 'health-badge checking',
    label: 'API Checking...',
  },
  online: {
    className: 'health-badge online',
    label: 'API Online',
  },
  offline: {
    className: 'health-badge offline',
    label: 'API Offline',
  },
};

const SAMPLE_GAMES_BY_SLUG = {
  'elden-ring': {
    title: 'Elden Ring',
    slug: 'elden-ring',
    summary: 'Open-world action role-playing game set in the Lands Between.',
    developer: 'FromSoftware',
    publisher: 'Bandai Namco Entertainment',
    releaseYear: 2022,
    genre: 'Action RPG',
    platforms: ['PC', 'PS5', 'Xbox Series X/S'],
    rating: 9.6,
    author: 'archivist_malenia',
    content: `## Overview\n\n**Elden Ring** is a dark fantasy action role-playing game directed by Hidetaka Miyazaki with worldbuilding contributions from George R. R. Martin.\n\n### Core Features\n- Seamless exploration across six major legacy dungeons\n- Mounted combat aboard Torrent, the Spectral Steed\n- Deep build customization via Ashes of War and Spirit Summons`,
  },
  'hollow-knight': {
    title: 'Hollow Knight',
    slug: 'hollow-knight',
    summary: 'Hand-drawn 2D Metroidvania adventure through the ruined kingdom of Hallownest.',
    developer: 'Team Cherry',
    publisher: 'Team Cherry',
    releaseYear: 2017,
    genre: 'Metroidvania',
    platforms: ['PC', 'Nintendo Switch', 'PS4', 'Xbox One'],
    rating: 9.4,
    author: 'cartographer_cornifer',
    content: `## Overview\n\n**Hollow Knight** challenges players to descend into the subterranean insect kingdom of Hallownest.\n\n### Core Features\n- Interconnected biomes filled with hidden shortcuts and lore tablets\n- Charm notch system allowing expressive combat and traversal loadouts\n- Over forty distinct boss encounters`,
  },
};

function ApiHealthBadge() {
  const [health, setHealth] = useState({
    state: 'checking',
    service: 'gamevault-api',
    dbState: 'unknown',
  });

  useEffect(() => {
    let active = true;

    fetch(`${API_BASE_URL}/health`)
      .then((res) => {
        if (!res.ok) throw new Error('Health request failed');
        return res.json();
      })
      .then((payload) => {
        if (!active) return;
        setHealth({
          state: payload?.status === 'ok' ? 'online' : 'offline',
          service: payload?.service || 'gamevault-api',
          dbState: payload?.dbState || 'unknown',
        });
      })
      .catch(() => {
        if (!active) return;
        setHealth({
          state: 'offline',
          service: 'gamevault-api',
          dbState: 'disconnected',
        });
      });

    return () => {
      active = false;
    };
  }, []);

  const badgeMeta = HEALTH_BADGE_META[health.state] || HEALTH_BADGE_META.offline;

  return (
    <span className={badgeMeta.className} title={`Service: ${health.service} | DB: ${health.dbState}`}>
      <span className="health-dot" />
      <span>
        {badgeMeta.label} ({health.dbState})
      </span>
    </span>
  );
}

function CatalogHomePage() {
  const games = Object.values(SAMPLE_GAMES_BY_SLUG);

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>GameVault Encyclopedia Catalog</h1>
          <p>Browse community-curated video game articles, technical infoboxes, and preservation records.</p>
        </div>
        <Link to="/games/new" className="btn-primary">
          + New Game Entry
        </Link>
      </div>

      <div className="filter-bar">
        <input className="input-control" type="search" placeholder="Search games by title or summary..." />
        <select className="select-control" defaultValue="">
          <option value="">All Genres</option>
          <option value="action-rpg">Action RPG</option>
          <option value="metroidvania">Metroidvania</option>
        </select>
        <select className="select-control" defaultValue="rating:desc">
          <option value="rating:desc">Top Rated</option>
          <option value="releaseYear:desc">Newest Releases</option>
          <option value="title:asc">Alphabetical (A-Z)</option>
        </select>
      </div>

      <div className="catalog-grid">
        {games.map((game) => (
          <article key={game.slug} className="game-card">
            <div>
              <div className="card-meta">
                <span>{game.genre}</span>
                <span>{game.releaseYear}</span>
              </div>
              <h2>
                <Link to={`/games/${game.slug}`}>{game.title}</Link>
              </h2>
              <p>{game.summary}</p>
            </div>
            <div className="card-meta">
              <span>Rating: {game.rating}/10</span>
              <Link to={`/games/${game.slug}`}>Read Wiki Article →</Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function NewGameEntryPage() {
  return (
    <section className="panel-card">
      <h1>Create New Game Encyclopedia Entry</h1>
      <form className="form-stack" onSubmit={(e) => e.preventDefault()}>
        <div className="form-field">
          <label htmlFor="game-title">Title</label>
          <input id="game-title" className="input-control" type="text" placeholder="e.g. Chrono Trigger" />
        </div>
        <div className="form-field">
          <label htmlFor="game-slug">Slug</label>
          <input id="game-slug" className="input-control" type="text" placeholder="e.g. chrono-trigger" />
        </div>
        <div className="form-field">
          <label htmlFor="game-genre">Genre Reference</label>
          <select id="game-genre" className="select-control" defaultValue="action-rpg">
            <option value="action-rpg">Action RPG</option>
            <option value="metroidvania">Metroidvania</option>
            <option value="jrpg">JRPG</option>
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="game-year">Release Year</label>
          <input id="game-year" className="input-control" type="number" defaultValue={2024} />
        </div>
        <div className="form-field">
          <label htmlFor="game-platforms">Platforms (comma-separated)</label>
          <input id="game-platforms" className="input-control" type="text" placeholder="PC, PS5, Nintendo Switch" />
        </div>
        <div className="form-field">
          <label htmlFor="game-rating">Rating (0 - 10)</label>
          <input id="game-rating" className="input-control" type="number" step="0.1" defaultValue={9.0} />
        </div>
        <div className="form-field">
          <label htmlFor="game-content">Markdown Wiki Article Content</label>
          <textarea
            id="game-content"
            className="textarea-control"
            rows={8}
            placeholder="Write the encyclopedia article using Markdown..."
          />
        </div>
        <button type="submit" className="btn-primary">
          Save Wiki Entry
        </button>
      </form>
    </section>
  );
}

function GameDetailPage() {
  const { slug } = useParams();
  const game = SAMPLE_GAMES_BY_SLUG[slug] || SAMPLE_GAMES_BY_SLUG['elden-ring'];

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>{game.title}</h1>
          <p>{game.summary}</p>
        </div>
        <Link to="/">← Back to Catalog</Link>
      </div>

      <div className="wiki-layout">
        <article className="wiki-article">
          <ReactMarkdown>{game.content}</ReactMarkdown>
        </article>

        <aside className="wiki-infobox">
          <h2 className="infobox-title">{game.title}</h2>
          <table className="infobox-table">
            <tbody>
              <tr>
                <th>Developer</th>
                <td>{game.developer}</td>
              </tr>
              <tr>
                <th>Publisher</th>
                <td>{game.publisher}</td>
              </tr>
              <tr>
                <th>Release Year</th>
                <td>{game.releaseYear}</td>
              </tr>
              <tr>
                <th>Genre</th>
                <td>{game.genre}</td>
              </tr>
              <tr>
                <th>Platforms</th>
                <td>{game.platforms.join(', ')}</td>
              </tr>
              <tr>
                <th>Rating</th>
                <td>{game.rating} / 10</td>
              </tr>
              <tr>
                <th>Author</th>
                <td>{game.author}</td>
              </tr>
            </tbody>
          </table>
        </aside>
      </div>
    </section>
  );
}

function LoginPage() {
  return (
    <section className="panel-card">
      <h1>Sign In to GameVault</h1>
      <form className="form-stack" onSubmit={(e) => e.preventDefault()}>
        <div className="form-field">
          <label htmlFor="login-email">Email Address</label>
          <input id="login-email" className="input-control" type="email" placeholder="editor@gamevault.local" />
        </div>
        <div className="form-field">
          <label htmlFor="login-password">Password</label>
          <input id="login-password" className="input-control" type="password" placeholder="••••••••" />
        </div>
        <button type="submit" className="btn-primary">
          Sign In
        </button>
      </form>
    </section>
  );
}

function RegisterPage() {
  return (
    <section className="panel-card">
      <h1>Create Contributor Account</h1>
      <form className="form-stack" onSubmit={(e) => e.preventDefault()}>
        <div className="form-field">
          <label htmlFor="register-username">Username</label>
          <input id="register-username" className="input-control" type="text" placeholder="archivist_knight" />
        </div>
        <div className="form-field">
          <label htmlFor="register-email">Email Address</label>
          <input id="register-email" className="input-control" type="email" placeholder="archivist@gamevault.local" />
        </div>
        <div className="form-field">
          <label htmlFor="register-password">Password</label>
          <input id="register-password" className="input-control" type="password" placeholder="Minimum 6 characters" />
        </div>
        <button type="submit" className="btn-primary">
          Register Account
        </button>
      </form>
    </section>
  );
}

function GenreAdminPage() {
  return (
    <section className="panel-card">
      <h1>Genre Taxonomy Administration</h1>
      <form className="form-stack" onSubmit={(e) => e.preventDefault()}>
        <div className="form-field">
          <label htmlFor="genre-name">Genre Name</label>
          <input id="genre-name" className="input-control" type="text" placeholder="e.g. Immersive Sim" />
        </div>
        <div className="form-field">
          <label htmlFor="genre-slug">Genre Slug</label>
          <input id="genre-slug" className="input-control" type="text" placeholder="e.g. immersive-sim" />
        </div>
        <div className="form-field">
          <label htmlFor="genre-description">Description</label>
          <textarea
            id="genre-description"
            className="textarea-control"
            rows={3}
            placeholder="System-driven games emphasizing emergent player agency."
          />
        </div>
        <button type="submit" className="btn-primary">
          Add Genre
        </button>
      </form>

      <table className="data-table" style={{ marginTop: '1.5rem' }}>
        <thead>
          <tr>
            <th>Name</th>
            <th>Slug</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Action RPG</td>
            <td>action-rpg</td>
            <td>Real-time combat merged with character progression and stats.</td>
          </tr>
          <tr>
            <td>Metroidvania</td>
            <td>metroidvania</td>
            <td>Non-linear utility-gated exploration across interconnected worlds.</td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}

export default function App() {
  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="brand-group">
          <Link to="/" className="brand-title">
            GameVault
          </Link>
          <ApiHealthBadge />
        </div>
        <nav className="nav-links">
          <NavLink to="/" end className="nav-link">
            Catalog
          </NavLink>
          <NavLink to="/games/new" className="nav-link">
            New Entry
          </NavLink>
          <NavLink to="/admin/genres" className="nav-link">
            Genres
          </NavLink>
          <NavLink to="/login" className="nav-link">
            Login
          </NavLink>
          <NavLink to="/register" className="nav-link">
            Register
          </NavLink>
        </nav>
      </header>

      <main className="main-container">
        <Routes>
          <Route path="/" element={<CatalogHomePage />} />
          <Route path="/games/new" element={<NewGameEntryPage />} />
          <Route path="/games/:slug" element={<GameDetailPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/admin/genres" element={<GenreAdminPage />} />
        </Routes>
      </main>
    </div>
  );
}
