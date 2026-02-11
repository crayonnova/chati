// WebRTC Signaling Server
// This server helps peers find and connect to each other

const express = require('express');
const http = require('http');
const socketIO = require('socket.io');
const path = require('path');
const twilio = require('twilio');
require('dotenv').config();

// Initialize Express app
const app = express();
const server = http.createServer(app);
const io = socketIO(server);

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

// Store connected users
const users = new Map();

// Handle Socket.io connections
io.on('connection', (socket) => {
  console.log(`New user connected: ${socket.id}`);

  // Register user
  socket.on('register', (username) => {
    users.set(socket.id, { username, socketId: socket.id });
    console.log(`User registered: ${username}`);

    // Notify all users about the new user
    socket.broadcast.emit('user-connected', {
      socketId: socket.id,
      username: username
    });

    // Send list of all connected users to the new user
    const userList = Array.from(users.values()).filter(u => u.socketId !== socket.id);
    socket.emit('users-list', userList);
  });

  // Handle offer (caller initiates connection)
  socket.on('offer', (data) => {
    console.log(`Offer from ${socket.id} to ${data.to}`);
    io.to(data.to).emit('offer', {
      from: socket.id,
      offer: data.offer,
      username: users.get(socket.id)?.username
    });
  });

  // Handle answer (callee responds)
  socket.on('answer', (data) => {
    console.log(`Answer from ${socket.id} to ${data.to}`);
    io.to(data.to).emit('answer', {
      from: socket.id,
      answer: data.answer
    });
  });

  // Handle ICE candidates
  socket.on('ice-candidate', (data) => {
    console.log(`ICE candidate from ${socket.id} to ${data.to}`);
    io.to(data.to).emit('ice-candidate', {
      from: socket.id,
      candidate: data.candidate
    });
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    const user = users.get(socket.id);
    users.delete(socket.id);

    // Notify others about disconnection
    if (user) {
      socket.broadcast.emit('user-disconnected', {
        socketId: socket.id,
        username: user.username
      });
    }
  });
});

app.get("/api/turn-token", async (req, res) => {
  try {
    const auth_token = process.env.TWILIO_AUTH_TOKEN;
    const sid = process.env.TWILIO_ACCOUNT_SID;
    console.log(auth_token)
    console.log(sid)
    const client = twilio(sid, auth_token);
    const token = await client.tokens.create();
    console.log(token);
    const { iceServers, username, password, ttl } = token;
    res.json({
      iceServers,
      username,
      password,
      ttl
    });
  } catch (error) {
    console.error('Error generating TURN token:', error);
    res.status(500).json({ error: 'Failed to generate TURN token' });
  }
});

// Start server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`WebRTC Signaling Server running on port ${PORT}`);
  console.log(`Open http://localhost:${PORT} in your browser`);
});
