import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function WikiSidebar({
  games,
  genres,
  activeGenre,
  featuredSlug = 'elden-ring',
  backlinks = [],
}) {
  const { user } = useAuth();

  return (
    <aside className="mw-sidebar" aria-label="Site navigation">
      <div className="mw-portal">
        <h3 className="mw-portal-heading">Navigation</h3>
        <ul className="mw-portal-list">
          <li>
            <Link to="/">Main page</Link>
          </li>
          <li>
            <Link to={`/games/${featuredSlug}`}>Featured article</Link>
          </li>
          <li>
            <Link to="/?genre=all">All encyclopedia entries</Link>
          </li>
          <li>
            <Link to="/graph">Knowledge graph</Link>
          </li>
          {user && (
            <li>
              <Link to="/games/new">Create article</Link>
            </li>
          )}
        </ul>
      </div>

      {Array.isArray(backlinks) && backlinks.length > 0 && (
        <div className="mw-portal">
          <h3 className="mw-portal-heading">What links here</h3>
          <ul className="mw-portal-list">
            {backlinks.map((source) => (
              <li key={source.slug}>
                <Link to={`/games/${source.slug}`}>{source.title}</Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mw-portal">
        <h3 className="mw-portal-heading">Browse by Genre</h3>
        <ul className="mw-portal-list">
          <li>
            <Link
              to="/?genre=all"
              className={activeGenre === 'all' ? 'mw-sidebar-link active' : 'mw-sidebar-link'}
            >
              All genres ({games.length})
            </Link>
          </li>
          {genres.map((genre) => (
            <li key={genre}>
              <Link
                to={`/?genre=${encodeURIComponent(genre)}`}
                className={activeGenre === genre ? 'mw-sidebar-link active' : 'mw-sidebar-link'}
              >
                {genre}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className="mw-portal">
        <h3 className="mw-portal-heading">Articles</h3>
        <ul className="mw-portal-list">
          {games.map((game) => (
            <li key={game.slug}>
              <Link to={`/games/${game.slug}`}>{game.title}</Link>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
