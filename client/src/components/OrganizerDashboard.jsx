import { useState, useEffect, useCallback } from 'react';
import { api } from '../api.js';
import Results from './Results.jsx';

export default function OrganizerDashboard({ user, onRoundStatusChange }) {
  const [rounds, setRounds] = useState([]);
  const [activeRound, setActiveRound] = useState(null);
  const [bourbons, setBourbons] = useState([]);
  const [progress, setProgress] = useState(null);
  const [view, setView] = useState('dashboard'); // dashboard | create | setup | results
  const [selectedRoundId, setSelectedRoundId] = useState(null);

  // Create round form
  const [memberLimit,setMemberLimit]=useState(4),[guestLimit,setGuestLimit]=useState(8),[hostTastes,setHostTastes]=useState(true);
  const [newRoundName, setNewRoundName] = useState('');
  const [newBourbonName, setNewBourbonName] = useState('');
  const [setupRound, setSetupRound] = useState(null);
  const [setupBourbons, setSetupBourbons] = useState([]);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const [roundsData, activeData] = await Promise.all([
        api.getRounds(),
        api.getActiveRound(),
      ]);
      setRounds(roundsData);
      if (activeData.round && (user.role==='organizer'||activeData.round.host_id===user.id)) {
        setActiveRound(activeData.round);
        onRoundStatusChange(activeData.round.status);
        if (activeData.round.status === 'active' || activeData.round.status === 'revealed') {
          const prog = await api.getProgress(activeData.round.id);
          setProgress(prog);
        }
      } else {
        setActiveRound(null);
        onRoundStatusChange(null);
      }
    } catch (err) {
      setError(err.message);
    }
  }, [onRoundStatusChange,user.id,user.role]);

  useEffect(() => {
    loadDashboard();
    const interval = setInterval(loadDashboard, 10000);
    return () => clearInterval(interval);
  }, [loadDashboard]);

  const flash = (msg, type = 'success') => {
    if (type === 'success') { setSuccess(msg); setTimeout(() => setSuccess(''), 3000); }
    else { setError(msg); setTimeout(() => setError(''), 4000); }
  };

  // Create a new round
  const handleCreateRound = async (e) => {
    e.preventDefault();
    if (!newRoundName.trim()) return;
    setLoading(true);
    try {
      const round = await api.createRound(newRoundName.trim(),{member_limit:memberLimit,guest_limit:guestLimit,host_tastes:hostTastes});
      setNewRoundName('');
      flash(`Round "${round.name}" created!`);
      await loadSetup(round.id);
    } catch (err) {
      flash(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadSetup = async (roundId) => {
    const { round, bourbons } = await api.getRound(roundId);
    setSetupRound(round);
    setSetupBourbons(bourbons);
    setView('setup');
  };

  // Add bourbon during setup
  const handleAddBourbon = async (e) => {
    e.preventDefault();
    if (!newBourbonName.trim() || !setupRound) return;
    setLoading(true);
    try {
      const bourbon = await api.addBourbon(setupRound.id, newBourbonName.trim());
      setSetupBourbons(prev => [...prev, bourbon]);
      setNewBourbonName('');
    } catch (err) {
      flash(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Remove bourbon during setup
  const handleRemoveBourbon = async (bourbonId) => {
    if (!setupRound) return;
    try {
      await api.removeBourbon(setupRound.id, bourbonId);
      setSetupBourbons(prev => prev.filter(b => b.id !== bourbonId));
    } catch (err) {
      flash(err.message, 'error');
    }
  };

  // Activate round
  const handleActivate = async () => {
    if (!setupRound) return;
    setLoading(true);
    try {
      await api.activateRound(setupRound.id);
      flash('Round activated! Tasters can now score.');
      await loadDashboard();
      setView('dashboard');
    } catch (err) {
      flash(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Reveal results
  const handleReveal = async () => {
    if (!activeRound) return;
    if (!confirm(`Reveal results for "${activeRound.name}"? This cannot be undone.`)) return;
    setLoading(true);
    try {
      await api.revealRound(activeRound.id);
      flash('Results revealed! 🎉');
      await loadDashboard();
      setView('results');
      setSelectedRoundId(activeRound.id);
    } catch (err) {
      flash(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const allComplete = progress?.progress?.length>0 && progress.progress.every(p => p.complete);

  // ---- VIEWS ----

  if (view === 'setup' && setupRound) {
    return (
      <main className="page">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setView('dashboard')}>
            ← Back
          </button>
          <h2 style={{ color: 'var(--gold)', flex: 1 }}>
            Setup: {setupRound.name}
          </h2>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        <div className="card card-amber mb-lg">
          <div className="section-header mb-md">
            <span className="section-title">Bourbons in This Round</span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {setupBourbons.length} / 8 max
            </span>
          </div>

          {setupBourbons.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', textAlign: 'center', padding: '1rem' }}>
              Add at least 1 whiskey to start the round
            </p>
          ) : (
            setupBourbons.map(b => (
              <div key={b.id} className="bourbon-setup-row">
                <span className="bourbon-setup-label">{b.anonymous_label}</span>
                <span className="bourbon-setup-name">{b.real_name}</span>
                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => handleRemoveBourbon(b.id)}
                >
                  ✕
                </button>
              </div>
            ))
          )}

          {setupBourbons.length < 8 && (
            <form onSubmit={handleAddBourbon} style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
              <input
                className="form-input"
                placeholder="e.g. Blanton's Single Barrel"
                value={newBourbonName}
                onChange={e => setNewBourbonName(e.target.value)}
                required
                autoFocus
              />
              <button type="submit" className="btn btn-secondary" disabled={loading}>
                Add
              </button>
            </form>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button
            className="btn btn-primary btn-lg"
            onClick={handleActivate}
            disabled={loading || setupBourbons.length < 1}
            style={{ flex: 1 }}
          >
            {loading ? 'Activating…' : '🥃 Activate Round'}
          </button>
        </div>

        {setupBourbons.length < 1 && (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textAlign: 'center', marginTop: '0.75rem' }}>
            Add at least 1 whiskey to activate
          </p>
        )}
      </main>
    );
  }

  if (view === 'results' && selectedRoundId) {
    return (
      <main className="page">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setView('dashboard')}>
            ← Back
          </button>
        </div>
        <Results roundId={selectedRoundId} isOrganizer={true} />
      </main>
    );
  }

  // DASHBOARD
  return (
    <main className="page">
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div>
          <h1>Organizer Dashboard</h1>
          <p style={{ color: 'var(--text-muted)', marginTop: '0.3rem', fontSize: '0.875rem' }}>
            Manage your blind tasting events
          </p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => setView('create')}
          style={{ marginTop: '0.25rem' }}
        >
          + New Round
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Active Round Panel */}
      {activeRound && (
        <div className="card card-amber mb-lg">
          <div className="section-header mb-md">
            <span className="section-title">
              {activeRound.status === 'active' ? '🟢 Active Round' : '🏆 Revealed Round'}
            </span>
            <span style={{
              fontSize: '0.75rem',
              padding: '0.2rem 0.6rem',
              borderRadius: '99px',
              background: activeRound.status === 'active'
                ? 'rgba(200, 134, 10, 0.15)'
                : 'rgba(212, 168, 67, 0.15)',
              color: activeRound.status === 'active' ? 'var(--amber-light)' : 'var(--gold)',
              border: '1px solid',
              borderColor: activeRound.status === 'active' ? 'var(--amber-dim)' : 'var(--gold)',
            }}>
              {activeRound.status.toUpperCase()}
            </span>
          </div>

          <h3 style={{ color: 'var(--cream)', marginBottom: '1rem' }}>{activeRound.name}</h3>

          {/* Progress */}
          {progress && activeRound.status === 'active' && (
            <div>
              <div className="section-title mb-sm">Taster Progress — {progress.progress.length} joined</div>
              <div className="progress-list mb-md">
                {progress.progress.map(p => (
                  <div key={p.id} className={`progress-row${p.complete ? ' complete' : ''}`}>
                    <span className="progress-name">{p.username}</span>
                    <span className={`progress-status ${p.complete ? 'status-complete' : 'status-pending'}`}>
                      {p.complete
                        ? `✓ Done (${p.submitted}/${p.total})`
                        : `${p.submitted}/${p.total} scored`
                      }
                    </span>
                  </div>
                ))}
              </div>

              {allComplete && (
                <div className="alert alert-success mb-md">
                  All tasters have submitted! Ready to reveal.
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  className="btn btn-primary"
                  onClick={handleReveal}
                  disabled={loading}
                  style={{ flex: 1, minWidth: 160 }}
                >
                  {loading ? 'Revealing…' : '🏆 Reveal Results'}
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => { setSelectedRoundId(activeRound.id); setView('results'); }}
                  style={{ flex: 1, minWidth: 160 }}
                >
                  Preview Results
                </button>
              </div>
            </div>
          )}

          {activeRound.status === 'revealed' && (
            <button
              className="btn btn-primary"
              onClick={() => { setSelectedRoundId(activeRound.id); setView('results'); }}
              style={{ width: '100%' }}
            >
              🏆 View Full Results
            </button>
          )}
        </div>
      )}

      {/* Create Round Inline Form */}
      {view === 'create' && (
        <div className="card mb-lg">
          <div className="section-header mb-md">
            <span className="section-title">Create New Round</span>
            <button className="btn btn-ghost btn-sm" onClick={() => setView('dashboard')}>Cancel</button>
          </div>
          <form onSubmit={handleCreateRound} style={{ display: 'flex', gap: '0.75rem' }}>
            <input
              className="form-input"
              placeholder="e.g. Summer Showdown 2024"
              value={newRoundName}
              onChange={e => setNewRoundName(e.target.value)}
              required
              autoFocus
            />
            <label>Founding member seats <select value={memberLimit} onChange={e=>setMemberLimit(Number(e.target.value))}>{Array.from({length:5},(_,i)=><option key={i}>{i}</option>)}</select></label>
            <label>Guest seats <select value={guestLimit} onChange={e=>setGuestLimit(Number(e.target.value))}>{Array.from({length:9},(_,i)=><option key={i}>{i}</option>)}</select></label>
            <label><input type="checkbox" checked={hostTastes} onChange={e=>setHostTastes(e.target.checked)}/> Host tastes</label>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? '…' : 'Create'}
            </button>
          </form>
        </div>
      )}

      {/* All Rounds List */}
      {rounds.length > 0 && (
        <div>
          <div className="section-title mb-md">All Rounds</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {rounds.map(round => (
              <div key={round.id} className="card" style={{ padding: '1rem 1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                  <div>
                    <div style={{ fontFamily: 'Playfair Display, serif', fontWeight: 600, color: 'var(--cream)' }}>
                      {round.name}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                      {new Date(round.created_at * 1000).toLocaleDateString()} · {round.status}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {round.status === 'setup' && (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => loadSetup(round.id)}
                      >
                        Configure
                      </button>
                    )}
                    {(round.status === 'active' || round.status === 'revealed') && (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => { setSelectedRoundId(round.id); setView('results'); }}
                      >
                        Results
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {rounds.length === 0 && !activeRound && (
        <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)' }}>
          <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🥃</div>
          <p style={{ fontFamily: 'Playfair Display, serif', fontSize: '1.2rem', color: 'var(--cream-dim)' }}>
            No tasting rounds yet
          </p>
          <p style={{ marginTop: '0.5rem', fontSize: '0.875rem' }}>
            Create your first round to get started
          </p>
          <button
            className="btn btn-primary mt-lg"
            onClick={() => setView('create')}
          >
            + Create First Round
          </button>
        </div>
      )}
    </main>
  );
}
