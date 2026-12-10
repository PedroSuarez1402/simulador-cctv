FROM node:22-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY backend-node/package.json ./backend-node/package.json
COPY frontend/package.json ./frontend/package.json

RUN npm ci --workspace=frontend --include-workspace-root=false && mkdir -p /app/frontend/node_modules

COPY frontend ./frontend

ARG NEXT_PUBLIC_BASE_PATH=/cctv
ARG NEXT_PUBLIC_NODE_API_URL=/api/cctv
ARG NEXT_PUBLIC_CORE_API_URL=/api/core
ARG NEXT_PUBLIC_SUITE_PORTAL_URL=http://localhost:8080

ENV NEXT_PUBLIC_BASE_PATH=$NEXT_PUBLIC_BASE_PATH
ENV NEXT_PUBLIC_NODE_API_URL=$NEXT_PUBLIC_NODE_API_URL
ENV NEXT_PUBLIC_CORE_API_URL=$NEXT_PUBLIC_CORE_API_URL
ENV NEXT_PUBLIC_SUITE_PORTAL_URL=$NEXT_PUBLIC_SUITE_PORTAL_URL
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm --workspace=frontend run build

FROM node:22-slim AS runner

WORKDIR /app

ARG NEXT_PUBLIC_BASE_PATH=/cctv
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_PUBLIC_BASE_PATH=$NEXT_PUBLIC_BASE_PATH

RUN apt-get update && apt-get install -y --no-install-recommends curl \
  && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/frontend/node_modules ./frontend/node_modules
COPY --from=builder /app/frontend/package.json ./frontend/package.json
COPY --from=builder /app/frontend/public ./frontend/public
COPY --from=builder /app/frontend/.next ./frontend/.next
COPY --from=builder /app/frontend/next.config.mjs ./frontend/next.config.mjs

WORKDIR /app/frontend

EXPOSE 3000

CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
