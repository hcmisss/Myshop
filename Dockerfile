FROM node:22-bookworm-slim
WORKDIR /app
RUN (apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*) || true
COPY package*.json ./
RUN npm ci --legacy-peer-deps || npm install --legacy-peer-deps
COPY . .
RUN npm run build
ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080 3000
CMD ["node", "--max-old-space-size=192", "server.js"]
