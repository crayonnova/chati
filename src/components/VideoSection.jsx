import VideoPlayer from './VideoPlayer';
import UsersList from './UsersList';
import Controls from './Controls';

/**
 * VideoSection
 * The main UI shown after the user logs in.
 * Contains local + remote video players, online users list,
 * call controls, and connection status.
 */
export default function VideoSection({
  users,
  localStream,
  remoteStream,
  status,
  isMuted,
  isVideoOff,
  remoteUsername,
  inCall,
  makeCall,
  hangUp,
  toggleMute,
  toggleVideo,
}) {
  return (
    <section className="video-section">
      {/* ── Video windows ────────────────────────────────── */}
      <div className="video-container">
        <VideoPlayer
          stream={localStream}
          label="You"
          muted
          isMuted={isMuted}
        />
        <VideoPlayer
          stream={remoteStream}
          label={remoteUsername}
        />
      </div>

      {/* ── Online users list ────────────────────────────── */}
      <UsersList users={users} onUserClick={makeCall} />

      {/* ── Call controls ───────────────────────────────── */}
      <Controls
        isMuted={isMuted}
        isVideoOff={isVideoOff}
        inCall={inCall}
        onMute={toggleMute}
        onVideo={toggleVideo}
        onHangUp={hangUp}
      />
    </section>
  );
}
