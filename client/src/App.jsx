import { useState, useEffect, useCallback } from 'react';
import { api } from './api.js';
import Archive from './components/Archive.jsx';
import Login from './components/Login.jsx';
import OrganizerDashboard from './components/OrganizerDashboard.jsx';
import TasterDashboard from './components/TasterDashboard.jsx';

export default function App() {
  const [hostView,setHostView]=useState(false);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeRoundStatus, setActiveRoundStatus] = useState(null);

  const checkAuth = useCallback(async () => {
    const token = localStorage.getItem('bourbon_token');
    if (!token) { setLoading(false); return; }
    try {
      const { user } = await api.me();
      setUser(user);
    } catch {
      localStorage.removeItem('bourbon_token');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { checkAuth(); }, [checkAuth]);

  // Poll for active round status to show banner
  useEffect(() => {
    if (!user) return;
    const poll = async () => {
      try {
        const { round } = await api.getActiveRound();
        setActiveRoundStatus(round?.status ?? null);
      } catch {}
    };
    poll();
    const interval = setInterval(poll, 10000);
    return () => clearInterval(interval);
  }, [user]);

  const handleLogin = ({ token, user }) => {
    localStorage.setItem('bourbon_token', token);
    setHostView(false);
    setUser(user);
  };

  const handleLogout = async () => {
    try { await api.logout(); } catch {}
    localStorage.removeItem('bourbon_token');
    setHostView(false);
    setUser(null);
    setActiveRoundStatus(null);
  };

  if (loading) {
    return (
      <div className="app-container">
        <div className="loading">🥃</div>
      </div>
    );
  }

  if (!user) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="app-container">
      {activeRoundStatus === 'active' && (
        <div className="banner banner-active">
          Blind Tasting Active 🥃 — Scoring is Open
        </div>
      )}
      {activeRoundStatus === 'revealed' && (
        <div className="banner banner-revealed">
          🏆 Results Revealed — The Truth is Out
        </div>
      )}

      <header className="header">
        <div className="header-brand">
          <span className="logo">Cask Crusaders 2.0</span>
          <span className="tagline">Blind Bourbon Tasting</span>
        </div>
        <div className="header-right">
          <span className="user-badge">
            <span>{user.displayName||user.username}</span>
            {' '}· {user.role}
          </span>
          <button className="btn btn-ghost" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>

      {(user.canHost||user.role==='organizer')&&<button className="btn btn-primary" onClick={()=>setHostView(!hostView)}>{hostView?'Switch to tasting':'Host a tasting'}</button>}
      <Archive user={user}/>
      {hostView ? (
        <OrganizerDashboard
          user={user}
          onRoundStatusChange={setActiveRoundStatus}
        />
      ) : (
        <TasterDashboard
          user={user}
          activeRoundStatus={activeRoundStatus}
          onRoundStatusChange={setActiveRoundStatus}
        />
      )}
    </div>
  );
}
