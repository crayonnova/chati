import { useState, useRef, useEffect } from 'react';
import { io } from 'socket.io-client';

/**
 * useWebRTC — manages the entire WebRTC + Socket.IO signaling lifecycle
 *
 * All mutable WebRTC objects (socket, peerConnection, streams, ICE servers)
 * are kept in refs so they persist across renders without triggering
 * unnecessary re-renders. React state is only used for values that
 * affect the UI (remote stream, user list, status, mute/video toggles).
 */
export default function useWebRTC() {
  // ── React state (triggers re-renders) ─────────────────────
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState('Initializing...');
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [remoteUsername, setRemoteUsername] = useState('Waiting for peer...');
  const [inCall, setInCall] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // ── Mutable refs (persist across renders, no re-render) ──
  const socketRef = useRef(null);
  const pcRef = useRef(null);
  const iceServersRef = useRef(null);
  const localStreamRef = useRef(null);
  const currentPeerRef = useRef(null);

  // ── STUN servers (fallback if TURN is unavailable) ───────
  const defaultIceServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  // ── Fetch TURN token from the Express API ────────────────
  const fetchTurnToken = async () => {
    try {
      const response = await fetch('/api/turn-token');
      if (!response.ok) {
        throw new Error('Failed to fetch TURN token');
      }
      const data = await response.json();
      iceServersRef.current = data.iceServers;
      setStatus('Connected to server (with TURN)');
    } catch (error) {
      console.error('Error fetching TURN token:', error);
      // Fallback to default STUN servers
      iceServersRef.current = defaultIceServers;
      setStatus('Connected to server (STUN only)');
    }
  };

  // ── Create RTCPeerConnection ─────────────────────────────
  const createPeerConnection = () => {
    const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });

    // Add local stream tracks to peer connection
    localStreamRef.current?.getTracks().forEach((track) => {
      pc.addTrack(track, localStreamRef.current);
    });

    // Handle remote stream
    pc.ontrack = (event) => {
      console.log('Received remote track');
      setRemoteStream(event.streams[0]);
    };

    // Relay ICE candidates to the remote peer
    pc.onicecandidate = (event) => {
      if (event.candidate && currentPeerRef.current) {
        console.log('Sending ICE candidate');
        socketRef.current.emit('ice-candidate', {
          to: currentPeerRef.current,
          candidate: event.candidate,
        });
      }
    };

    // Update connection status
    pc.onconnectionstatechange = () => {
      console.log('Connection state:', pc.connectionState);
      setStatus(`Connection: ${pc.connectionState}`);
    };

    pcRef.current = pc;
    return pc;
  };

  // ── Hang up the current call ──────────────────────────────
  const hangUp = () => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    setRemoteStream(null);
    setRemoteUsername('Waiting for peer...');
    currentPeerRef.current = null;
    setInCall(false);
    setStatus('Call ended');
  };

  // ── Handle incoming ICE candidate ────────────────────────
  const handleIceCandidate = async (data) => {
    try {
      if (pcRef.current) {
        await pcRef.current.addIceCandidate(data.candidate);
      }
    } catch (error) {
      console.error('Error adding ICE candidate:', error);
    }
  };

  // ── Handle incoming answer ───────────────────────────────
  const handleAnswer = async (data) => {
    try {
      await pcRef.current.setRemoteDescription(data.answer);
      setStatus('In call');
    } catch (error) {
      console.error('Error handling answer:', error);
    }
  };

  // ── Handle incoming offer ────────────────────────────────
  const handleOffer = async (data) => {
    if (currentPeerRef.current) {
      // Already in a call, reject
      return;
    }

    const accept = confirm(`Incoming call from ${data.username}. Accept?`);
    if (!accept) {
      return;
    }

    currentPeerRef.current = data.from;
    setRemoteUsername(data.username);
    setInCall(true);

    const pc = createPeerConnection();

    try {
      // Set remote description
      await pc.setRemoteDescription(data.offer);

      // Create answer
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      // Send answer to peer
      socketRef.current.emit('answer', {
        to: data.from,
        answer: answer,
      });

      setStatus('In call');
    } catch (error) {
      console.error('Error handling offer:', error);
      hangUp();
    }
  };

  // ── Make an outgoing call (create offer) ─────────────────
  const makeCall = async (targetSocketId, targetUsername) => {
    if (currentPeerRef.current) {
      alert('Already in a call. Hang up first.');
      return;
    }

    currentPeerRef.current = targetSocketId;
    setRemoteUsername(targetUsername);
    setInCall(true);

    const pc = createPeerConnection();

    try {
      // Create offer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      // Send offer to peer
      socketRef.current.emit('offer', {
        to: targetSocketId,
        offer: offer,
      });

      setStatus('Calling...');
    } catch (error) {
      console.error('Error creating offer:', error);
      hangUp();
    }
  };

  // ── Initialize Socket.IO connection ──────────────────────
  const setupSocket = () => {
    // In development, connect to the Express server on port 3000.
    // In production, the Express server serves the React app, so
    // we connect to the same origin (no URL needed).
    const serverUrl = import.meta.env.DEV
      ? 'http://localhost:3023'
      : undefined;

    const socket = io(serverUrl);
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Connected to signaling server');
      setStatus('Connected to server');
      fetchTurnToken();
    });

    socket.on('users-list', (users) => {
      setUsers(users);
    });

    socket.on('user-connected', (user) => {
      setUsers((prev) => [...prev, user]);
    });

    socket.on('user-disconnected', (user) => {
      setUsers((prev) =>
        prev.filter((u) => u.socketId !== user.socketId)
      );
      if (currentPeerRef.current === user.socketId) {
        hangUp();
      }
    });

    socket.on('offer', async (data) => {
      console.log('Received offer from:', data.from);
      await handleOffer(data);
    });

    socket.on('answer', async (data) => {
      console.log('Received answer from:', data.from);
      await handleAnswer(data);
    });

    socket.on('ice-candidate', async (data) => {
      console.log('Received ICE candidate from:', data.from);
      await handleIceCandidate(data);
    });
  };

  // ── Login: get user media + register with server ────────
  const login = async (username) => {
    if (!username.trim()) {
      alert('Please enter your name');
      return false;
    }

    try {
      // Get user media (camera and microphone)
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      setLocalStream(stream);
      localStreamRef.current = stream;

      // Set up signaling and register with the server
      setupSocket();
      socketRef.current.emit('register', username);

      setIsLoggedIn(true);
      setStatus('Ready to make calls');
      return true;
    } catch (error) {
      console.error('Error accessing media devices:', error);
      alert('Unable to access camera/microphone. Please check permissions.');
      return false;
    }
  };

  // ── Toggle mute / unmute audio ───────────────────────────
  const toggleMute = () => {
    const audioTrack = localStreamRef.current?.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      setIsMuted(!audioTrack.enabled);
    }
  };

  // ── Toggle video on / off ──────────────────────────────────
  const toggleVideo = () => {
    const videoTrack = localStreamRef.current?.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      setIsVideoOff(!videoTrack.enabled);
    }
  };

  // ── Cleanup on unmount ────────────────────────────────────
  useEffect(() => {
    return () => {
      if (pcRef.current) {
        pcRef.current.close();
      }
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
      // Stop local media tracks
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  // ── Return values consumed by components ──────────────────
  return {
    // state
    localStream,
    remoteStream,
    users,
    status,
    isMuted,
    isVideoOff,
    remoteUsername,
    inCall,
    isLoggedIn,

    // actions
    login,
    makeCall,
    hangUp,
    toggleMute,
    toggleVideo,
  };
}
