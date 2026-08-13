/**
 * Controls
 * Audio mute toggle, video toggle, and hang-up button.
 * Visual state is driven by `isMuted` / `isVideoOff` props.
 */
export default function Controls({
  isMuted,
  isVideoOff,
  inCall,
  onMute,
  onVideo,
  onHangUp,
}) {
  return (
    <div className="controls">
      <button
        className={`mute-btn ${isMuted ? 'muted' : ''}`}
        onClick={onMute}
      >
        {isMuted ? 'Unmute' : 'Mute'}
      </button>

      <button
        className={`video-btn ${isVideoOff ? 'stopped' : ''}`}
        onClick={onVideo}
      >
        {isVideoOff ? 'Start Video' : 'Stop Video'}
      </button>

      <button
        className="hangup-btn"
        onClick={onHangUp}
        disabled={!inCall}
      >
        Hang Up
      </button>
    </div>
  );
}
