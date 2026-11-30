import { Link } from "react-router-dom";

export default function Navbar({ health }) {
  const isOk = health && health.status === "ok";
  const badgeClass = isOk ? "api-badge online" : "api-badge offline";
  const badgeText = health
    ? health.status + " / DB: " + health.database
    : "checking...";

  return (
    <header className="navbar-wrapper">
      <div className="navbar-container">
        <Link to="/" className="brand-logo">GameVault Wiki</Link>
        <nav className="nav-links">
          <Link to="/">Catalog</Link>
          <Link to="/games/elden-ring">Sample Detail</Link>
          <Link to="/games/new">Create Game</Link>
          <Link to="/admin/genres">Genres</Link>
          <Link to="/login">Login</Link>
          <Link to="/register" className="btn-primary">Register</Link>
        </nav>
        <span className={badgeClass}>
          API: {badgeText}
        </span>
      </div>
    </header>
  );
}
