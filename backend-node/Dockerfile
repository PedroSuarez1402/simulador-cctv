FROM node:22-slim AS builder

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY backend-node/package.json ./backend-node/package.json
COPY frontend/package.json ./frontend/package.json

RUN npm ci --workspace=backend-node --include-workspace-root=false && mkdir -p /app/backend-node/node_modules

COPY backend-node ./backend-node

RUN npm --workspace=backend-node run prisma:generate && npm --workspace=backend-node run build

FROM node:22-slim AS runner

WORKDIR /app

ENV NODE_ENV=production

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/backend-node/node_modules ./backend-node/node_modules
COPY --from=builder /app/backend-node/package.json ./backend-node/package.json
COPY --from=builder /app/backend-node/dist ./backend-node/dist
COPY --from=builder /app/backend-node/prisma ./backend-node/prisma

RUN mkdir -p /app/backend-node/uploads/models /app/backend-node/uploads/thumbnails /app/backend-node/uploads/floorplans

WORKDIR /app/backend-node

EXPOSE 4000

CMD ["node", "dist/server.js"]
