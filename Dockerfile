# --- Build stage: install all dependencies and produce the Vite bundle -------
# No `# syntax=` frontend on purpose: this file sticks to stock BuildKit, so it
# builds without pulling docker/dockerfile from Docker Hub first.
FROM node:22-alpine AS build

# Override with `--build-arg NPM_REGISTRY=https://registry.npmjs.org` if needed.
ARG NPM_REGISTRY=https://registry.npmmirror.com

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --registry=$NPM_REGISTRY --no-audit --no-fund

COPY . .
RUN npm run build

# --- Production dependencies: compile better-sqlite3 for musl once -----------
# Alpine has no prebuilt better-sqlite3 binary, so keep the toolchain in this
# throwaway stage. The final image only receives the resulting node_modules.
FROM node:22-alpine AS prod-deps

ARG NPM_REGISTRY=https://registry.npmmirror.com

WORKDIR /app

COPY package.json package-lock.json ./
RUN apk add --no-cache python3 make g++ \
    && npm ci --registry=$NPM_REGISTRY --omit=dev --no-audit --no-fund \
    && apk del python3 make g++ \
    && npm cache clean --force

# --- Runtime stage: production dependencies + server sources only -------------
FROM node:22-alpine AS runtime

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    CADENCE_DATA_DIR=/app/data

RUN apk add --no-cache libstdc++

COPY package.json ./
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY tsconfig.json server.ts ./
COPY server ./server
COPY src/types ./src/types
COPY src/utils ./src/utils
COPY src/data ./src/data

# Run as the unprivileged node user; the data volume stays writable by it.
RUN mkdir -p /app/data/uploads && chown -R node:node /app

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "--import", "tsx", "server.ts"]
