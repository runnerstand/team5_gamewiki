import { useCallback, useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import AiNavigatorDrawer from './components/AiNavigatorDrawer.jsx';
import Navbar from './components/Navbar.jsx';
import { usePreferences } from './context/PreferencesContext.jsx';
import { apiFetch } from './lib/api.js';
import AdminGenresPage from './pages/admin/AdminGenresPage.jsx';
import AdminReviewPage from './pages/admin/AdminReviewPage.jsx';
import AdminUsersPage from './pages/admin/AdminUsersPage.jsx';
import ArticleEditorPage from './pages/ArticleEditorPage.jsx';
import ArticleHistoryPage from './pages/ArticleHistoryPage.jsx';
import ArticlePage from './pages/ArticlePage.jsx';
import { LoginPage, RegisterPage, VerifyEmailPage } from './pages/AuthPages.jsx';
import CommunityPage from './pages/CommunityPage.jsx';
import HomePage from './pages/HomePage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';
import TeamsPage from './pages/TeamsPage.jsx';
import UserProfilePage from './pages/UserProfilePage.jsx';

export default function App() {
  const { aiDrawerOpen, closeAiDrawer } = usePreferences();
  const [games, setGames] = useState([]);
  const [genreRecords, setGenreRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadGames = useCallback(async () => {
    try {
      const [gamesData, genresData] = await Promise.all([
        apiFetch('/games'),
        apiFetch('/genres'),
      ]);
      setGames(gamesData);
      setGenreRecords(genresData);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGames();
  }, [loadGames]);

  const genres =
    genreRecords.length > 0
      ? genreRecords.map((g) => g.name)
      : Array.from(new Set(games.map((g) => g.genre?.name).filter(Boolean)));

  return (
    <div id="top" className="mw-root">
      <Navbar games={games} />
      <Routes>
        <Route
          path="/"
          element={
            <HomePage
              games={games}
              genres={genres}
              genreRecords={genreRecords}
              loading={loading}
              error={error}
            />
          }
        />
        <Route
          path="/games/new"
          element={
            <ArticleEditorPage games={games} genres={genres} onArticlesChanged={loadGames} />
          }
        />
        <Route
          path="/games/:slug/edit"
          element={
            <ArticleEditorPage games={games} genres={genres} onArticlesChanged={loadGames} />
          }
        />
        <Route
          path="/games/:slug/history"
          element={
            <ArticleHistoryPage games={games} genres={genres} onArticlesChanged={loadGames} />
          }
        />
        <Route
          path="/games/:slug/talk"
          element={<CommunityPage games={games} genres={genres} />}
        />
        <Route
          path="/games/:slug"
          element={
            <ArticlePage
              games={games}
              genres={genres}
              onArticlesChanged={loadGames}
            />
          }
        />
        <Route path="/community" element={<CommunityPage games={games} genres={genres} />} />
        <Route path="/teams" element={<TeamsPage games={games} genres={genres} />} />
        <Route path="/teams/:slug" element={<TeamsPage games={games} genres={genres} />} />
        <Route path="/login" element={<LoginPage games={games} genres={genres} />} />
        <Route path="/register" element={<RegisterPage games={games} genres={genres} />} />
        <Route path="/verify-email" element={<VerifyEmailPage games={games} genres={genres} />} />
        <Route path="/notifications" element={<NotificationsPage games={games} genres={genres} />} />
        <Route path="/users/:username" element={<UserProfilePage games={games} genres={genres} />} />
        <Route
          path="/admin/users"
          element={
            <AdminUsersPage games={games} genres={genres} onArticlesChanged={loadGames} />
          }
        />
        <Route
          path="/admin/genres"
          element={
            <AdminGenresPage games={games} genres={genres} onArticlesChanged={loadGames} />
          }
        />
        <Route
          path="/admin/review"
          element={
            <AdminReviewPage games={games} genres={genres} onArticlesChanged={loadGames} />
          }
        />
        <Route path="*" element={<NotFoundPage games={games} genres={genres} />} />
      </Routes>
      <AiNavigatorDrawer open={aiDrawerOpen} onClose={closeAiDrawer} />
    </div>
  );
}
