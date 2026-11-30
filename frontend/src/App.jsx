import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import GameCard from "./components/GameCard.jsx";
import "./App.css";

const PREVIEW_GAMES = [
  { slug: "elden-ring", title: "Elden Ring", genre: "Action RPG", release_year: 2022, developer: "FromSoftware", summary: "Open-world fantasy action RPG set in the Lands Between." },
  { slug: "stardew-valley", title: "Stardew Valley", genre: "Simulation", release_year: 2016, developer: "ConcernedApe", summary: "Country-life RPG focused on farming, crafting, and town community." },
  { slug: "hades", title: "Hades", genre: "Roguelike", release_year: 2020, developer: "Supergiant Games", summary: "Fast-paced rogue-like dungeon crawler set in the Greek Underworld." }
];

function CatalogPage() {
  const [search, setSearch] = useState("");
  const [genre, setGenre] = useState("all");
  const [sort, setSort] = useState("year_desc");

  const filtered = PREVIEW_GAMES
    .filter((g) => (genre === "all" || g.genre === genre) && (g.title.toLowerCase().includes(search.toLowerCase()) || g.developer.toLowerCase().includes(search.toLowerCase())))
    .sort((a, b) => (sort === "year_desc" ? b.release_year - a.release_year : a.title.localeCompare(b.title)));

  return (
    <main className="page-container">
      <section className="hero-box">
        <h1>GameVault Video Game Encyclopedia</h1>
        <p>Browse, search, filter by genre, and sort community game wiki articles.</p>
        <div className="filter-bar">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by game title or developer..." />
          <select value={genre} onChange={(e) => setGenre(e.target.value)}>
            <option value="all">All Genres</option>
            <option value="Action RPG">Action RPG</option>
            <option value="Simulation">Simulation</option>
            <option value="Roguelike">Roguelike</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="year_desc">Sort: Newest Release Year</option>
            <option value="title_asc">Sort: Title A to Z</option>
          </select>
        </div>
      </section>
      <section className="game-grid">
        {filtered.map((game) => <GameCard key={game.slug} game={game} />)}
      </section>
    </main>
  );
}

function Placeholder({ title }) {
  return (
    <main className="page-container">
      <div className="hero-box">
        <h2>{title}</h2>
        <p>Frontend route shell ready for Phase 3 and Phase 4 REST API integration.</p>
      </div>
    </main>
  );
}

export default function App() {
  const [health, setHealth] = useState(null);

  useEffect(() => {
    fetch("http://localhost:5000/api/health")
      .then((res) => res.json())
      .then((data) => setHealth(data))
      .catch(() => setHealth({ status: "offline", database: "disconnected" }));
  }, []);

  return (
    <BrowserRouter>
      <Navbar health={health} />
      <Routes>
        <Route path="/" element={<CatalogPage />} />
        <Route path="/games/new" element={<Placeholder title="Create Game Wiki Article" />} />
        <Route path="/games/:slug" element={<Placeholder title="Game Detail & Structured Infobox" />} />
        <Route path="/admin/genres" element={<Placeholder title="Admin Genre Management" />} />
        <Route path="/login" element={<Placeholder title="User Login" />} />
        <Route path="/register" element={<Placeholder title="User Registration" />} />
      </Routes>
    </BrowserRouter>
  );
}
