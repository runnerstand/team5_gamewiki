import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { apiFetch } from '../../lib/api.js';

export default function AdminArticlesTab({ onArticlesChanged, setError, setNotice }) {
  const { refreshPendingCount } = useAuth();
  const [allArticles, setAllArticles] = useState([]);
  const [teamsList, setTeamsList] = useState([]);
  const [loadingArticles, setLoadingArticles] = useState(true);
  const [articleSearch, setArticleSearch] = useState('');
  const [busyKey, setBusyKey] = useState('');

  async function loadArticlesAndTeams() {
    setLoadingArticles(true);
    try {
      const [gamesData, teamsData] = await Promise.all([
        apiFetch('/games?includeArchived=true'),
        apiFetch('/teams'),
      ]);
      setAllArticles(Array.isArray(gamesData) ? gamesData : []);
      setTeamsList(Array.isArray(teamsData) ? teamsData : []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingArticles(false);
    }
  }

  useEffect(() => {
    loadArticlesAndTeams();
  }, []);

  async function handleGovernanceChange(article, nextTeamId, nextEditPolicy) {
    setError('');
    setNotice('');
    setBusyKey(`gov-${article.slug}`);
    try {
      const res = await apiFetch(`/games/${encodeURIComponent(article.slug)}/governance`, {
        method: 'PATCH',
        body: JSON.stringify({
          editorialTeam: nextTeamId || null,
          editPolicy: nextEditPolicy,
        }),
      });
      setAllArticles((prev) =>
        prev.map((entry) => (entry.slug === article.slug ? res.game : entry))
      );
      await onArticlesChanged();
      await refreshPendingCount();
      setNotice(`Updated governance for "${article.title}".`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function handleArchiveToggleInArticles(article) {
    setError('');
    setNotice('');
    setBusyKey(`art-archive-${article.slug}`);
    try {
      if (article.archived) {
        const res = await apiFetch(`/games/${encodeURIComponent(article.slug)}/restore`, {
          method: 'POST',
        });
        setAllArticles((prev) =>
          prev.map((entry) => (entry.slug === article.slug ? res.game : entry))
        );
        setNotice(`Restored article "${article.title}".`);
      } else {
        const res = await apiFetch(`/games/${encodeURIComponent(article.slug)}`, {
          method: 'DELETE',
        });
        setAllArticles((prev) =>
          prev.map((entry) => (entry.slug === article.slug ? res.game : entry))
        );
        setNotice(`Archived article "${article.title}".`);
      }
      await onArticlesChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  const articleSearchNeedle = articleSearch.trim().toLowerCase();
  const filteredArticles = allArticles.filter((g) => {
    if (!articleSearchNeedle) {
      return true;
    }
    return (
      String(g.title || '').toLowerCase().includes(articleSearchNeedle) ||
      String(g.slug || '').toLowerCase().includes(articleSearchNeedle) ||
      String(g.developer || '').toLowerCase().includes(articleSearchNeedle)
    );
  });

  return (
    <>
      <div className="mw-admin-filter-bar">
        <div className="mw-control-group">
          <label htmlFor="admin-article-search">Filter articles by title, slug, or developer</label>
          <input
            id="admin-article-search"
            type="search"
            value={articleSearch}
            onChange={(event) => setArticleSearch(event.target.value)}
            placeholder="Search articles..."
          />
        </div>
      </div>

      {loadingArticles ? (
        <div className="mw-empty-state">Loading articles...</div>
      ) : filteredArticles.length === 0 ? (
        <div className="mw-empty-state">No matching articles found.</div>
      ) : (
        <div className="mw-table-wrap">
          <table className="mw-directory-table">
            <thead>
              <tr>
                <th>Article</th>
                <th>Status</th>
                <th>Editorial team</th>
                <th>Edit policy</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredArticles.map((g) => {
                const currentTeamId = g.editorialTeam?._id || g.editorialTeam || '';
                const currentPolicy = g.editPolicy || 'open';
                return (
                  <tr key={g._id || g.slug}>
                    <td>
                      <Link to={`/games/${g.slug}`} className="mw-article-link">
                        {g.title}
                      </Link>
                      <div className="mw-entry-meta">
                        <code>{g.slug}</code> &middot; {g.developer} ({g.releaseYear})
                      </div>
                    </td>
                    <td>
                      <span
                        className={
                          g.archived
                            ? 'mw-status-badge mw-status-rejected'
                            : 'mw-status-badge mw-status-approved'
                        }
                      >
                        {g.archived ? 'Archived' : 'Active'}
                      </span>
                    </td>
                    <td>
                      <select
                        aria-label={`Editorial team for ${g.title}`}
                        className="mw-table-select"
                        value={currentTeamId}
                        disabled={Boolean(busyKey)}
                        onChange={(event) =>
                          handleGovernanceChange(g, event.target.value, currentPolicy)
                        }
                      >
                        <option value="">None</option>
                        {teamsList.map((team) => (
                          <option key={team._id} value={team._id}>
                            {team.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        aria-label={`Edit policy for ${g.title}`}
                        className="mw-table-select"
                        value={currentPolicy}
                        disabled={Boolean(busyKey)}
                        onChange={(event) =>
                          handleGovernanceChange(g, currentTeamId, event.target.value)
                        }
                      >
                        <option value="open">Open</option>
                        <option value="team_only">Team only</option>
                        <option value="admin_locked">Admin locked</option>
                      </select>
                    </td>
                    <td>
                      <div className="mw-inline-actions">
                        <Link to={`/games/${g.slug}/edit`} className="mw-button">
                          Edit
                        </Link>
                        <button
                          type="button"
                          className={
                            g.archived
                              ? 'mw-button mw-button-primary'
                              : 'mw-button mw-button-danger'
                          }
                          disabled={Boolean(busyKey)}
                          onClick={() => handleArchiveToggleInArticles(g)}
                        >
                          {busyKey === `art-archive-${g.slug}`
                            ? 'Updating...'
                            : g.archived
                              ? 'Restore'
                              : 'Archive'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
