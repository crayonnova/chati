import { useEffect, useRef } from 'react';

/**
 * VideoPlayer
 * A reusable video component that attaches a MediaStream to a <video> element.
 * Uses a ref + useEffect to avoid React re-rendering conflicts with
 * the DOM-managed video element.
 */
export default function VideoPlayer({ stream, label, muted, isMuted }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream || null;
    }
  }, [stream]);

  return (
    <div className="video-wrapper">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className={isMuted ? 'muted' : ''}
      />
      <p>{label}</p>
    </div>
  );
}
