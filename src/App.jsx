import { useState } from 'react';
import LoginSection from './components/LoginSection';
import VideoSection from './components/VideoSection';
import Status from './components/Status';
import useWebRTC from './hooks/useWebRTC';

function App() {
  const { isLoggedIn, login, ...webrtcProps } = useWebRTC();

  return (
    <div className="container">
      <h1>Chati (ALPHA)</h1>
      <Status status={webrtcProps.status} />
      {!isLoggedIn ? (
        <LoginSection onLogin={login} />
      ) : (
        <VideoSection {...webrtcProps} />
      )}
    </div>
  );
}

export default App;
