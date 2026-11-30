import { Link } from "react-router-dom";

export default function GameCard({ game }) {
  return (
    <article className="game-card">
      <div className="game-card-header">
        <span className="genre-tag">{game.genre}</span>
        <span className="year-tag">{game.release_year}</span>
      </div>
      <h3>{game.title}</h3>
      <p className="developer-text">Developer: {game.developer}</p>
      <p className="summary-text">{game.summary}</p>
      <Link to={"/games/" + game.slug} className="card-link">Read Wiki Article</Link>
    </article>
  );
}
