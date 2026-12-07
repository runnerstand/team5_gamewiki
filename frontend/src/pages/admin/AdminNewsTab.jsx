import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { apiFetch } from '../../lib/api.js';

const NEWS_CATEGORY_KEY = {
  release: 'newsCategoryRelease',
  update: 'newsCategoryUpdate',
  milestone: 'newsCategoryMilestone',
  industry: 'newsCategoryIndustry',
};

export default function AdminNewsTab({ games, setError, setNotice }) {
  const { t } = usePreferences();
  const [newsItems, setNewsItems] = useState([]);
  const [loadingNews, setLoadingNews] = useState(true);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsCategory, setNewsCategory] = useState('release');
  const [newsRelatedGame, setNewsRelatedGame] = useState('');
  const [busyKey, setBusyKey] = useState('');

  async function loadNews() {
    setLoadingNews(true);
    try {
      const data = await apiFetch('/news?all=true');
      setNewsItems(Array.isArray(data) ? data : []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingNews(false);
    }
  }

  useEffect(() => {
    loadNews();
  }, []);

  async function handleCreateNews(event) {
    event.preventDefault();
    const title = newsTitle.trim();
    const summary = newsSummary.trim();
    if (!title || title.length > 160) {
      setError('News title must be between 1 and 160 characters.');
      return;
    }
    if (!summary || summary.length > 400) {
      setError('News summary must be between 1 and 400 characters.');
      return;
    }

    setError('');
    setNotice('');
    setBusyKey('create-news');
    try {
      const payload = {
        title,
        summary,
        category: newsCategory,
      };
      if (newsRelatedGame) {
        payload.relatedGame = newsRelatedGame;
      }
      await apiFetch('/news', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setNewsTitle('');
      setNewsSummary('');
      setNewsCategory('release');
      setNewsRelatedGame('');
      await loadNews();
      setNotice('Published news item.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  async function handleDeleteNews(id) {
    setError('');
    setNotice('');
    setBusyKey(`delete-news-${id}`);
    try {
      await apiFetch(`/news/${id}`, { method: 'DELETE' });
      await loadNews();
      setNotice('Deleted news item.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  return (
    <>
      <form className="mw-news-admin-form" onSubmit={handleCreateNews} noValidate>
        <div className="mw-form-grid">
          <div className="mw-form-field">
            <label htmlFor="admin-news-title">Headline</label>
            <input
              id="admin-news-title"
              type="text"
              maxLength={160}
              value={newsTitle}
              onChange={(event) => setNewsTitle(event.target.value)}
              placeholder="e.g. Celeste 6th anniversary update"
              disabled={Boolean(busyKey)}
            />
          </div>
          <div className="mw-form-field">
            <label htmlFor="admin-news-category">Category</label>
            <select
              id="admin-news-category"
              value={newsCategory}
              onChange={(event) => setNewsCategory(event.target.value)}
              disabled={Boolean(busyKey)}
            >
              <option value="release">{t('newsCategoryRelease')}</option>
              <option value="update">{t('newsCategoryUpdate')}</option>
              <option value="milestone">{t('newsCategoryMilestone')}</option>
              <option value="industry">{t('newsCategoryIndustry')}</option>
            </select>
          </div>
          <div className="mw-form-field">
            <label htmlFor="admin-news-game">Related article (optional)</label>
            <select
              id="admin-news-game"
              value={newsRelatedGame}
              onChange={(event) => setNewsRelatedGame(event.target.value)}
              disabled={Boolean(busyKey)}
            >
              <option value="">None</option>
              {games.map((game) => (
                <option key={game._id} value={game._id}>
                  {game.title}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mw-form-field">
          <label htmlFor="admin-news-summary">Summary</label>
          <textarea
            id="admin-news-summary"
            rows={2}
            maxLength={400}
            value={newsSummary}
            onChange={(event) => setNewsSummary(event.target.value)}
            placeholder="Concise summary for the Main Page In the news box"
            disabled={Boolean(busyKey)}
          />
        </div>
        <div className="mw-form-actions">
          <button
            type="submit"
            className="mw-button mw-button-primary"
            disabled={Boolean(busyKey)}
          >
            {busyKey === 'create-news' ? 'Publishing...' : 'Publish news item'}
          </button>
        </div>
      </form>

      {loadingNews ? (
        <div className="mw-empty-state">Loading news items...</div>
      ) : newsItems.length === 0 ? (
        <div className="mw-empty-state">{t('newsEmpty')}</div>
      ) : (
        <div className="mw-table-wrap">
          <table className="mw-directory-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Title</th>
                <th>Related article</th>
                <th>Author</th>
                <th>Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {newsItems.map((item) => {
                const catKey = NEWS_CATEGORY_KEY[item.category] || 'newsCategoryIndustry';
                const rawDate = item.publishedAt || item.createdAt;
                return (
                  <tr key={item._id}>
                    <td>
                      <span className={`mw-news-cat mw-news-cat-${item.category || 'industry'}`}>
                        {t(catKey)}
                      </span>
                    </td>
                    <td>
                      <strong>{item.title}</strong>
                      <div className="mw-entry-meta">{item.summary}</div>
                    </td>
                    <td>
                      {item.relatedGame?.slug ? (
                        <Link to={`/games/${item.relatedGame.slug}`} className="mw-article-link">
                          {item.relatedGame.title}
                        </Link>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td>{item.author?.username || '-'}</td>
                    <td>{rawDate ? new Date(rawDate).toLocaleDateString() : '-'}</td>
                    <td>
                      <button
                        type="button"
                        className="mw-button mw-button-danger"
                        disabled={Boolean(busyKey)}
                        onClick={() => handleDeleteNews(item._id)}
                      >
                        {busyKey === `delete-news-${item._id}` ? 'Deleting...' : 'Delete'}
                      </button>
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
