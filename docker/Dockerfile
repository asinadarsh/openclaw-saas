FROM node:22-bookworm

WORKDIR /app

# Install system utilities
RUN apt-get update && apt-get install -y curl dnsutils && rm -rf /var/lib/apt/lists/*

# Install OpenClaw globally so the 'openclaw' command is available
RUN npm install -g openclaw@latest

# Copy local package files (for the API if needed, though mostly for the host)
COPY package*.json ./

# Default command (will be overridden by the API)
CMD ["openclaw", "--help"]
