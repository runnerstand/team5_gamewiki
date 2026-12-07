import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../lib/api.js';

export default function AdminTeamsTab({ users, onUsersLoaded, setError, setNotice }) {
  const [teamsList, setTeamsList] = useState([]);
  const [loadingTeams, setLoadingTeams] = useState(true);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamDescription, setNewTeamDescription] = useState('');
  const [newTeamLead, setNewTeamLead] = useState('');
  const [busyKey, setBusyKey] = useState('');

  async function loadTeams() {
    setLoadingTeams(true);
    try {
      const [teamsData, usersData] = await Promise.all([
        apiFetch('/teams'),
        users.length === 0 ? apiFetch('/users') : Promise.resolve(null),
      ]);
      setTeamsList(Array.isArray(teamsData) ? teamsData : []);
      if (Array.isArray(usersData)) {
        onUsersLoaded(usersData);
      }
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingTeams(false);
    }
  }

  useEffect(() => {
    loadTeams();
  }, []);

  async function handleCreateTeam(event) {
    event.preventDefault();
    const name = newTeamName.trim();
    const description = newTeamDescription.trim();
    if (!name || name.length > 80) {
      setError('Team name must be between 1 and 80 characters.');
      return;
    }
    if (description.length > 300) {
      setError('Team description must be at most 300 characters.');
      return;
    }
    if (!newTeamLead) {
      setError('Select a team lead before creating a team.');
      return;
    }

    setError('');
    setNotice('');
    setBusyKey('create-team');
    try {
      await apiFetch('/teams', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          lead: newTeamLead,
        }),
      });
      setNewTeamName('');
      setNewTeamDescription('');
      setNewTeamLead('');
      await loadTeams();
      setNotice(`Created editorial team "${name}".`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyKey('');
    }
  }

  return (
    <>
      <form className="mw-admin-team-form" onSubmit={handleCreateTeam} noValidate>
        <div className="mw-form-grid">
          <div className="mw-form-field">
            <label htmlFor="admin-team-name">Team name</label>
            <input
              id="admin-team-name"
              type="text"
              maxLength={80}
              value={newTeamName}
              onChange={(event) => setNewTeamName(event.target.value)}
              placeholder="e.g. WikiProject RPGs"
              disabled={Boolean(busyKey)}
            />
          </div>
          <div className="mw-form-field">
            <label htmlFor="admin-team-lead">Team lead</label>
            <select
              id="admin-team-lead"
              value={newTeamLead}
              onChange={(event) => setNewTeamLead(event.target.value)}
              disabled={Boolean(busyKey)}
            >
              <option value="">Select team lead...</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.username} ({u.role})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mw-form-field">
          <label htmlFor="admin-team-description">Description (max 300 characters)</label>
          <textarea
            id="admin-team-description"
            rows={2}
            maxLength={300}
            value={newTeamDescription}
            onChange={(event) => setNewTeamDescription(event.target.value)}
            placeholder="Scope and editorial mission for this WikiProject team"
            disabled={Boolean(busyKey)}
          />
        </div>
        <div className="mw-form-actions">
          <button
            type="submit"
            className="mw-button mw-button-primary"
            disabled={Boolean(busyKey)}
          >
            {busyKey === 'create-team' ? 'Creating...' : 'Create team'}
          </button>
        </div>
      </form>

      {loadingTeams ? (
        <div className="mw-empty-state">Loading teams...</div>
      ) : teamsList.length === 0 ? (
        <div className="mw-empty-state">No editorial teams created yet.</div>
      ) : (
        <div className="mw-table-wrap">
          <table className="mw-directory-table">
            <thead>
              <tr>
                <th>Team</th>
                <th>Lead</th>
                <th>Members</th>
                <th>Articles</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {teamsList.map((team) => (
                <tr key={team._id}>
                  <td>
                    <Link
                      to={`/teams/${encodeURIComponent(team.slug)}`}
                      className="mw-article-link"
                    >
                      {team.name}
                    </Link>
                  </td>
                  <td>
                    {team.lead?.username ? (
                      <Link to={`/users/${encodeURIComponent(team.lead.username)}`}>
                        {team.lead.username}
                      </Link>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td>{Array.isArray(team.members) ? team.members.length : 0}</td>
                  <td>{team.articleCount ?? 0}</td>
                  <td>{team.description || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
