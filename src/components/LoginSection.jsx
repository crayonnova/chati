import { useState } from 'react';

/**
 * LoginSection
 * Renders the name input + "Join Chat" button.
 * On submit it calls the parent's `onLogin(username)` callback.
 */
export default function LoginSection({ onLogin }) {
  const [username, setUsername] = useState('');

  const handleJoin = async () => {
    const success = await onLogin(username);
    // If login failed (e.g. camera permission denied), keep the form visible
    if (!success) return;
  };

  return (
    <section className="login-section">
      <h2>Enter Your Name</h2>
      <input
        type="text"
        className="username-input"
        placeholder="Your name"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        onKeyPress={(e) => e.key === 'Enter' && handleJoin()}
      />
      <button className="join-btn" onClick={handleJoin}>
        Join Chat
      </button>
    </section>
  );
}
