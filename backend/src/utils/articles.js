import Game from '../models/Game.js';
import { extractWikiLinks } from './wikilinks.js';

export function populateGame(gameId) {
  return Game.findById(gameId)
    .populate('genre', 'name slug')
    .populate('author', 'username role')
    .populate('editorialTeam', 'name slug')
    .populate('currentRevision');
}

export async function applySnapshotToGame(game, snapshot, revisionId) {
  Object.assign(game, snapshot, {
    links: extractWikiLinks(snapshot.content),
    version: game.version + 1,
    currentRevision: revisionId,
  });
  await game.save();
  return populateGame(game._id);
}
