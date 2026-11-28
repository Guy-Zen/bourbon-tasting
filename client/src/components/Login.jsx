import { useState } from 'react';
import { api } from '../api.js';

export default function Login({ onLogin }) {
  const [guest,setGuest]=useState(false);
  const [guestHost,setGuestHost]=useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      let result;
      if(guest){const r=await fetch('/api/guest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:username.trim(),code:password,host:guestHost})});result=await r.json();if(!r.ok)throw Error(result.error);}
      else result=await api.login(username.trim(),password);
      onLogin(result);
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-logo">
        <h1>Cask Crusaders</h1>
        <p>Blind Bourbon Tasting</p>
      </div>

      <div className="card login-card">
        <h2 style={{ textAlign: 'center', color: 'var(--cream)', marginBottom: '0.25rem' }}>
          Welcome Back
        </h2>
        <p style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.5rem' }}>
          Sign in to join the tasting
        </p>

        <div className="login-divider" />
        <button type="button" className="btn btn-ghost" onClick={()=>{setGuest(!guest);setUsername("");setPassword("")}}>{guest?"Member sign in":"Join as guest"}</button>

        {error && <div className="alert alert-error">{error}</div>}

        {guest&&<label><input type="checkbox" checked={guestHost} onChange={e=>setGuestHost(e.target.checked)}/> Host a tasting (host access code required)</label>}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
          <div className="form-group">
            <label className="form-label">{guest?'Guest name (optional)':'Crusader code name'}</label>
            <input
              className="form-input"
              type="text"
              autoComplete="username"
              placeholder={guest?"Leave blank for numbered guest":"Aftertaste Analyst / organizer"}
              value={username}
              onChange={e => setUsername(e.target.value)}
              required={!guest}
              autoFocus
            />
          </div>
          <div className="form-group">
            <label className="form-label">{guest?(guestHost?"Guest host code":"Guest access code"):"Password"}</label>
            <input
              className="form-input"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg w-full"
            style={{ marginTop: '0.5rem' }}
            disabled={loading}
          >
            {loading ? 'Signing in…' : 'Sign In 🥃'}
          </button>
        </form>

        <div className="login-divider" style={{ marginBottom: 0 }} />

        <p style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '1rem' }}>
          Ask your organizer for credentials
        </p>
      </div>
    </div>
  );
}
