// WebRTC Client Implementation
// This file contains the core WebRTC logic
// Global variables
let socket;
let localStream;
let peerConnection;
let currentPeer = null;
let username = '';
let iceServers = null;

// STUN servers for NAT traversal
const configuration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

// DOM elements
const loginSection = document.getElementById('login-section');
const videoSection = document.getElementById('video-section');
const usernameInput = document.getElementById('username-input');
const loginBtn = document.getElementById('login-btn');
const localVideo = document.getElementById('local-video');
const remoteVideo = document.getElementById('remote-video');
const remoteUsername = document.getElementById('remote-username');
const usersList = document.getElementById('users-list');
const muteBtn = document.getElementById('mute-btn');
const videoBtn = document.getElementById('video-btn');
const hangupBtn = document.getElementById('hangup-btn');
const statusText = document.getElementById('status-text');

async function fetchTurnToken() {
  try {
    const response = await fetch('/api/turn-token');
    if (!response.ok) {
      throw new Error('Failed to fetch TURN token');
    }
    const data = await response.json();
    iceServers = data.iceServers;
    console.log('TURN token fetched successfully');
    updateStatus('Connected to server (with TURN)');
  } catch (error) {
    console.error('Error fetching TURN token:', error);
    // Fallback to default STUN servers
    iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ];
    updateStatus('Connected to server (STUN only)');
  }
}
// Initialize Socket.io connection
function initializeSocket() {
  socket = io();

  // Socket event listeners
  socket.on('connect', () => {
    console.log('Connected to signaling server');
    updateStatus('Connected to server');
    fetchTurnToken();
  });

  socket.on('users-list', (users) => {
    updateUsersList(users);
  });

  socket.on('user-connected', (user) => {
    addUserToList(user);
  });

  socket.on('user-disconnected', (user) => {
    removeUserFromList(user.socketId);
    if (currentPeer === user.socketId) {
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
}

// Login and get user media
loginBtn.addEventListener('click', async () => {
  username = usernameInput.value.trim();
  if (!username) {
    alert('Please enter your name');
    return;
  }

  try {
    console.log("working click")
    // Get user media (camera and microphone)
    localStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true
    });

    // Display local video
    localVideo.srcObject = localStream;

    // Register with server
    socket.emit('register', username);

    // Show video section
    loginSection.style.display = 'none';
    videoSection.style.display = 'block';

    updateStatus('Ready to make calls');
  } catch (error) {
    console.error('Error accessing media devices:', error);
    alert('Unable to access camera/microphone. Please check permissions.');
  }
});

// Create peer connection
function createPeerConnection() {
  peerConnection = new RTCPeerConnection({ iceServers });

  // Add local stream tracks to peer connection
  localStream.getTracks().forEach(track => {
    peerConnection.addTrack(track, localStream);
  });

  // Handle remote stream
  peerConnection.ontrack = (event) => {
    console.log('Received remote track');
    remoteVideo.srcObject = event.streams[0];
  };

  // Handle ICE candidates
  peerConnection.onicecandidate = (event) => {
    if (event.candidate) {
      console.log('Sending ICE candidate');
      socket.emit('ice-candidate', {
        to: currentPeer,
        candidate: event.candidate
      });
    }
  };

  // Handle connection state changes
  peerConnection.onconnectionstatechange = () => {
    console.log('Connection state:', peerConnection.connectionState);
    updateStatus(`Connection: ${peerConnection.connectionState}`);
  };
}

// Make a call (create offer)
async function makeCall(targetSocketId, targetUsername) {
  if (currentPeer) {
    alert('Already in a call. Hang up first.');
    return;
  }

  currentPeer = targetSocketId;
  remoteUsername.textContent = targetUsername;

  createPeerConnection();

  try {
    // Create offer
    const offer = await peerConnection.createOffer();
    await peerConnection.setLocalDescription(offer);

    // Send offer to peer
    socket.emit('offer', {
      to: targetSocketId,
      offer: offer
    });

    updateStatus('Calling...');
  } catch (error) {
    console.error('Error creating offer:', error);
    hangUp();
  }
}

// Handle incoming offer
async function handleOffer(data) {
  if (currentPeer) {
    // Already in a call, reject
    return;
  }

  const accept = confirm(`Incoming call from ${data.username}. Accept?`);
  if (!accept) {
    return;
  }

  currentPeer = data.from;
  remoteUsername.textContent = data.username;

  createPeerConnection();

  try {
    // Set remote description
    await peerConnection.setRemoteDescription(data.offer);

    // Create answer
    const answer = await peerConnection.createAnswer();
    await peerConnection.setLocalDescription(answer);

    // Send answer to peer
    socket.emit('answer', {
      to: data.from,
      answer: answer
    });

    updateStatus('In call');
  } catch (error) {
    console.error('Error handling offer:', error);
    hangUp();
  }
}

// Handle incoming answer
async function handleAnswer(data) {
  try {
    await peerConnection.setRemoteDescription(data.answer);
    updateStatus('In call');
  } catch (error) {
    console.error('Error handling answer:', error);
  }
}

// Handle incoming ICE candidate
async function handleIceCandidate(data) {
  try {
    if (peerConnection) {
      await peerConnection.addIceCandidate(data.candidate);
    }
  } catch (error) {
    console.error('Error adding ICE candidate:', error);
  }
}

// Update users list
function updateUsersList(users) {
  usersList.innerHTML = '';
  users.forEach(user => addUserToList(user));
}

// Add user to list
function addUserToList(user) {
  const li = document.createElement('li');
  li.textContent = user.username;
  li.dataset.socketId = user.socketId;
  li.addEventListener('click', () => {
    makeCall(user.socketId, user.username);
  });
  usersList.appendChild(li);
}

// Remove user from list
function removeUserFromList(socketId) {
  const li = usersList.querySelector(`[data-socket-id="${socketId}"]`);
  if (li) {
    li.remove();
  }
}

// Hang up
function hangUp() {
  if (peerConnection) {
    peerConnection.close();
    peerConnection = null;
  }

  remoteVideo.srcObject = null;
  remoteUsername.textContent = 'Waiting for peer...';
  currentPeer = null;

  updateStatus('Call ended');
}

// Mute/unmute audio
muteBtn.addEventListener('click', () => {
  const audioTrack = localStream.getAudioTracks()[0];
  if (audioTrack) {
    audioTrack.enabled = !audioTrack.enabled;
    muteBtn.textContent = audioTrack.enabled ? 'Mute' : 'Unmute';
    muteBtn.classList.toggle('muted');
  }
});

// Toggle video
videoBtn.addEventListener('click', () => {
  const videoTrack = localStream.getVideoTracks()[0];
  if (videoTrack) {
    videoTrack.enabled = !videoTrack.enabled;
    videoBtn.textContent = videoTrack.enabled ? 'Stop Video' : 'Start Video';
    videoBtn.classList.toggle('stopped');
  }
});

// Hang up button
hangupBtn.addEventListener('click', hangUp);

// Update status
function updateStatus(status) {
  statusText.textContent = status;
}

// Initialize application
initializeSocket();

// Handle page unload
