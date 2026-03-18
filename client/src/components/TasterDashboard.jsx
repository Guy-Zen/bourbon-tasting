import { useState, useEffect, useCallback } from 'react';
import { api } from '../api.js';
import ScoreInput from './ScoreInput.jsx';
import Results from './Results.jsx';

export default function TasterDashboard({ user, onRoundStatusChange }) {
  const [round, setRound] = useState(null);
  const [bourbons, setBourbons] = useState([]);
  const [myScores, setMyScores] = useState({}); // bourbonId -> {rating, notes}
  const [pendingScores, setPendingScores] = useState({}); // bourbonId -> {rating, notes}
  const [saving, setSaving] = useState({});
  const [saved, setSaved] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadRound = useCallback(async () => {
    try {
      const { round, bourbons } = await api.getActiveRound();
      setRound(round ?? null);
      setBourbons(bourbons ?? []);
      onRoundStatusChange(round?.status ?? null);

      if (round) {
        const scores = await api.getMyScores(round.id);
        const scoreMap = {};
        scores.forEach(s => {
          scoreMap[s.bourbon_id] = { rating: s.rating, notes: s.notes || '' };
        });
        setMyScores(scoreMap);
        // Only set pending from saved scores if not already set
        setPendingScores(prev => {
          const merged = { ...scoreMap };
          Object.keys(prev).forEach(id => {
            if (prev[id] !== undefined) merged[id] = prev[id];
          });
          return merged;
        });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [onRoundStatusChange]);

  useEffect(() => {
    loadRound();
    const interval = setInterval(loadRound, 12000);
    return () => clearInterval(interval);
  }, [loadRound]);

  const getScore = (bourbonId) => pendingScores[bourbonId] || { rating: null, notes: '' };

  const setRating = (bourbonId, rating) => {
    setPendingScores(prev => ({
      ...prev,
      [bourbonId]: { ...getScore(bourbonId), rating },
    }));
  };

  const setNotes = (bourbonId, notes) => {
    setPendingScores(prev => ({
      ...prev,
      [bourbonId]: { ...getScore(bourbonId), notes },
    }));
  };

  const handleSubmit = async (bourbon) => {
    const score = getScore(bourbon.id);
    if (!score.rating) {
      setError(`Please select a rating for ${bourbon.anonymous_label}`);
      setTimeout(() => setError(''), 3000);
      return;
    }

    setSaving(prev => ({ ...prev, [bourbon.id]: true }));
    try {
      await api.submitScore(bourbon.id, score.rating, score.notes);
      setMyScores(prev => ({ ...prev, [bourbon.id]: score }));
      setSaved(prev => ({ ...prev, [bourbon.id]: true }));
      setTimeout(() => setSaved(prev => ({ ...prev, [bourbon.id]: false })), 2000);
    } catch (err) {
      setError(err.message);
      setTimeout(() => setError(''), 4000);
    } finally {
      setSaving(prev => ({ ...prev, [bourbon.id]: false }));
    }
  };

  const submittedCount = bourbons.filter(b => myScores[b.id]).length;
  const allSubmitted = bourbons.length > 0 && submittedCount === bourbons.length;

  if (loading) return <div className="loading">🥃</div>;

  // No active round
  if (!round) {
    return (
      <main className="page">
        <div style={{ textAlign: 'center', padding: '4rem 1rem' }}>
          <div style={{ fontSize: '4rem', marginBottom: '1.5rem' }}>🥃</div>
          <h2 style={{ color: 'var(--cream-dim)' }}>No Active Tasting</h2>
          <p style={{ color: 'var(--text-muted)', marginTop: '0.75rem' }}>
            Waiting for the organizer to start a round…
          </p>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '0.5rem' }}>
            This page refreshes automatically
          </p>
        </div>
      </main>
    );
  }

  // Revealed — show results
  if (round.status === 'revealed') {
    return (
      <main className="page">
        <Results roundId={round.id} isOrganizer={false} />
      </main>
    );
  }

  // Active — scoring view
  return (
    <main className="page">
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ color: 'var(--gold)' }}>{round.name}</h1>
        <div style={{
          marginTop: '0.5rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap',
        }}>
          <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
            Score each bourbon from 1–10
          </span>
          <span style={{
            fontSize: '0.75rem',
            color: submittedCount === bourbons.length ? 'var(--amber-light)' : 'var(--text-muted)',
            fontFamily: 'JetBrains Mono, monospace',
          }}>
            {submittedCount}/{bourbons.length} submitted
          </span>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {allSubmitted && (
        <div className="alert alert-success mb-md">
          ✓ All scores submitted! Waiting for the organizer to reveal results.
        </div>
      )}

      {bourbons.map((bourbon, idx) => {
        const score = getScore(bourbon.id);
        const isSubmitted = !!myScores[bourbon.id];
        const isSaving = saving[bourbon.id];
        const justSaved = saved[bourbon.id];
        const isDirty = isSubmitted && (
          score.rating !== myScores[bourbon.id]?.rating ||
          (score.notes || '') !== (myScores[bourbon.id]?.notes || '')
        );

        return (
          <div
            key={bourbon.id}
            className={`bourbon-card${isSubmitted ? (isDirty ? ' scored' : ' scored-complete') : ''}`}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <div className="bourbon-label">{bourbon.anonymous_label}</div>
              {isSubmitted && !isDirty && (
                <span style={{ fontSize: '0.75rem', color: 'var(--green)', fontWeight: 600 }}>
                  ✓ Submitted
                </span>
              )}
              {isDirty && (
                <span style={{ fontSize: '0.75rem', color: 'var(--amber-dim)' }}>
                  Unsaved changes
                </span>
              )}
            </div>

            <div className="form-group mb-md">
              <label className="form-label">Your Rating</label>
              <ScoreInput
                value={score.rating}
                onChange={(rating) => setRating(bourbon.id, rating)}
              />
              {score.rating && (
                <div style={{
                  marginTop: '0.4rem',
                  fontSize: '0.8rem',
                  color: 'var(--text-muted)',
                  textAlign: 'right',
                  fontFamily: 'JetBrains Mono, monospace',
                }}>
                  {score.rating <= 3 && 'Rough around the edges'}
                  {score.rating >= 4 && score.rating <= 6 && 'Decent sip'}
                  {score.rating >= 7 && score.rating <= 8 && 'Solid pour'}
                  {score.rating >= 9 && 'Exceptional!'}
                </div>
              )}
            </div>

            <div className="form-group mb-md">
              <label className="form-label">Tasting Notes <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem', textTransform: 'none', letterSpacing: 0 }}>(optional)</span></label>
              <textarea
                className="form-input"
                placeholder="Vanilla, oak, caramel… what do you taste?"
                value={score.notes}
                onChange={e => setNotes(bourbon.id, e.target.value)}
                rows={2}
              />
            </div>

            <button
              className={`btn w-full ${isSubmitted && !isDirty ? 'btn-secondary' : 'btn-primary'}`}
              onClick={() => handleSubmit(bourbon)}
              disabled={isSaving || !score.rating || (isSubmitted && !isDirty)}
            >
              {isSaving ? 'Saving…' :
               justSaved ? '✓ Saved!' :
               isSubmitted && !isDirty ? '✓ Submitted' :
               isSubmitted ? 'Update Score' :
               'Submit Score'}
            </button>
          </div>
        );
      })}

      {bourbons.length === 0 && (
        <div className="alert alert-info">
          No bourbons in this round yet. Check back soon.
        </div>
      )}
    </main>
  );
}
