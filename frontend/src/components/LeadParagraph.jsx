export default function LeadParagraph({ game }) {
  if (game.summary.toLowerCase().startsWith(game.title.toLowerCase())) {
    return (
      <p className="mw-lead">
        <strong>{game.summary.slice(0, game.title.length)}</strong>
        {game.summary.slice(game.title.length)}
      </p>
    );
  }
  return <p className="mw-lead">{game.summary}</p>;
}
