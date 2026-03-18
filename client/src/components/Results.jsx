import { useState, useEffect } from 'react';
import { api } from '../api.js';

const MEDALS = ['🥇', '🥈', '🥉'];

function Podium({ results }) {
  // Top 3 only
  const top = results.slice(0, 3);
  const [first, second, third] = top;

  if (top.length < 2) {
    return null;
  }

  const places = second
    ? [
        { item: second, cls: 'second', medal: '🥈' },
        { item: first, cls: 'first', medal: '🥇' },
        third ? { item: third, cls: 'third', medal: '🥉' } : null,
      ].filter(Boolean)
    : null;

  if (!places) return null;

  return (
    <div className="podium">
      {places.map(({ item, cls, medal }) => (
        <div key={item.id} className={`podium-place ${cls}`}>
          <div className="podium-card">
            <div className="podium-medal">{medal}</div>
            <div className="podium-score">
              {item.avg_rating != null ? item.avg_rating.toFixed(1) : '—'}
            </div>
            <div className="podium-real-name">{item.real_name}</div>
            <div className="podium-anon">{item.anonymous_label}</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              {item.score_count} vote{item.score_count !== 1 ? 's' : ''}
            </div>
          </div>
          <div className="podium-base" />
        </div>
      ))}
    </div>
  );
}

export default function Results({ roundId, isOrganizer }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const result = await api.getResults(roundId);
        if (!cancelled) setData(result);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    // Poll if organizer viewing
    const interval = isOrganizer ? setInterval(load, 8000) : null;
    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
    };
  }, [roundId, isOrganizer]);

  if (loading) return <div className="loading" style={{ padding: '2rem' }}>Loading results…</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data) return null;

  const { round, results } = data;

  return (
    <div>
      <div className="results-header">
        <h2 style={{ color: 'var(--gold)' }}>🏆 {round.name}</h2>
        <p style={{ color: 'var(--text-muted)', marginTop: '0.4rem', fontSize: '0.875rem' }}>
          Final Rankings
        </p>
      </div>

      {results.length >= 2 && <Podium results={results} />}

      <div className="divider" />

      <div className="section-header">
        <span className="section-title">Full Ranking</span>
      </div>

      <div className="results-list">
        {results.map((item, idx) => (
          <div key={item.id}>
            <div
              className="result-row"
              style={{ cursor: isOrganizer && item.scores ? 'pointer' : 'default' }}
              onClick={() => {
                if (isOrganizer && item.scores) {
                  setExpanded(expanded === item.id ? null : item.id);
                }
              }}
            >
              <div className={`result-rank rank-${idx + 1}`}>
                {idx < 3 ? MEDALS[idx] : `#${idx + 1}`}
              </div>
              <div className="result-info">
                <div className="result-real-name">{item.real_name}</div>
                <div className="result-anon">{item.anonymous_label}</div>
              </div>
              <div className="result-score">
                <div className="result-avg">
                  {item.avg_rating != null ? item.avg_rating.toFixed(1) : '—'}
                </div>
                <div className="result-votes">
                  {item.score_count} vote{item.score_count !== 1 ? 's' : ''}
                  {isOrganizer && item.scores && (
                    <span style={{ marginLeft: '0.4rem', color: 'var(--amber-dim)' }}>
                      {expanded === item.id ? '▲' : '▼'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {isOrganizer && expanded === item.id && item.scores && (
              <div style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border)',
                borderTop: 'none',
                borderRadius: '0 0 8px 8px',
                padding: '0.5rem',
                marginTop: '-2px',
                marginBottom: '0.25rem',
              }}>
                <table className="scores-table">
                  <thead>
                    <tr>
                      <th>Taster</th>
                      <th>Rating</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {item.scores.map((s, i) => (
                      <tr key={i}>
                        <td style={{ color: 'var(--amber-dim)' }}>{s.username}</td>
                        <td style={{ color: 'var(--gold)', fontWeight: '700' }}>{s.rating}</td>
                        <td style={{ color: 'var(--text-muted)', fontFamily: 'Inter, sans-serif', fontSize: '0.8rem' }}>
                          {s.notes || <span style={{ opacity: 0.4 }}>—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </div>

      {results.length === 0 && (
        <div className="alert alert-info">No scores have been submitted yet.</div>
      )}
    </div>
  );
}
