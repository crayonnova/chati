# ──────────────────────────────────────────────────────────────
#  Chati — WebRTC Video Calling (React + Express + Socket.IO)
#  Multi-stage build: build React frontend, then bundle in lean
#  Node.js production image with only server-side dependencies.
# ──────────────────────────────────────────────────────────────

# ─── Build Stage ──────────────────────────────────────────────
# Installs ALL dependencies (including devDependencies) so Vite
# can compile the React frontend into static assets in dist/.
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package manifests first to leverage Docker layer caching.
# Dependencies are only reinstalled when package*.json changes.
COPY package*.json ./

# Install ALL dependencies (devDependencies needed for Vite build)
RUN npm ci

# Copy the rest of the source code
COPY . .

# Build the React frontend → outputs to dist/
RUN npm run build

# ─── Production Runtime Stage ─────────────────────────────────
# Fresh image with only production dependencies — no build tools,
# no devDependencies, no source code beyond what's needed.
FROM node:20-alpine AS production

# Set NODE_ENV so Express/Socket.IO run in production mode
ENV NODE_ENV=production

# Create a non-root user for security best practices
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser

WORKDIR /app

# Copy package manifests for a production-only install
COPY package*.json ./

# Install ONLY production dependencies (omit devDependencies)
RUN npm ci --omit=dev

# Copy the pre-built React frontend from the builder stage
COPY --from=builder /app/dist ./dist

# Copy the Express server source
COPY --chown=appuser:appuser server.js ./

# Expose the port the application listens on
# (matches PORT env var in server.js, defaults to 3023)
EXPOSE 3023

# Start the server
CMD ["node", "server.js"]
