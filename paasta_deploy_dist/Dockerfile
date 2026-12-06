FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm install --omit=dev --legacy-peer-deps
COPY server.js ./
COPY client ./client
ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080 3000
CMD ["node", "--max-old-space-size=192", "server.js"]
