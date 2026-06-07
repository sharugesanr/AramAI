import React, { useState } from 'react';
import './Login.css';

const HARDCODED_USERS = [
  { username: 'admin', password: 'aramai123', name: 'Admin User' },
  { username: 'demo', password: 'demo123', name: 'Demo User' },
  { username: 'sharugesan', password: 'psnacet', name: 'Sharugesan R' },
];

function Login({ onLogin, theme, toggleTheme }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    setTimeout(() => {
      const user = HARDCODED_USERS.find(
        u => u.username === username && u.password === password
      );
      if (user) {
        onLogin({ name: user.name, username: user.username });
      } else {
        setError('Invalid username or password');
        setLoading(false);
      }
    }, 800);
  };

  const handleGuestAccess = () => {
    onLogin({ name: 'Guest', username: 'guest' });
  };

  return (
    <div className="login-page">
      <button className="theme-toggle" onClick={toggleTheme}>
        {theme === 'light' ? '🌙' : '☀️'}
      </button>

      <div className="login-container">
        {/* Logo */}
        <div className="login-logo">
          <div className="logo-icon">A</div>
          <h1>AramAI</h1>
          <p>Indian Legal Assistant</p>
          <span className="logo-tamil">இந்திய சட்ட உதவியாளர்</span>
        </div>

        {/* Login form */}
        <form className="login-form" onSubmit={handleLogin}>
          <div className="form-group">
            <label>Username</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              autoComplete="username"
              required
            />
          </div>

          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              autoComplete="current-password"
              required
            />
          </div>

          {error && <p className="error-msg">{error}</p>}

          <button
            type="submit"
            className="login-btn"
            disabled={loading}
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        {/* Divider */}
        <div className="divider">
          <span>or</span>
        </div>

        {/* Guest access */}
        <button className="guest-btn" onClick={handleGuestAccess}>
          Continue without login
        </button>

        <p className="login-note">
          No account needed — just click above to start getting legal help
        </p>
      </div>
    </div>
  );
}

export default Login;