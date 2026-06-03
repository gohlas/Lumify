# ── Stage 1: Build ─────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# ── Install dependencies ────────────────────────────────────────────
# Copy ONLY package.json first — Docker caches this layer.
# npm install only re-runs when package.json changes, not on every code change.
COPY package.json package-lock.json* ./

# Use npm ci for faster, reproducible installs
# --prefer-offline uses cache when available
# --no-audit skips security audit (speeds up install)
RUN npm ci --prefer-offline --no-audit --no-fund || npm install --no-audit --no-fund

# ── Build the app ───────────────────────────────────────────────────
COPY . .
RUN npm run build

# ── Stage 2: Serve with Nginx + bundled Node logger ─────────────────
FROM nginx:alpine

# Node.js for the bundled logger service (no npm deps needed — pure built-ins)
RUN apk add --no-cache nodejs

COPY --from=builder /app/dist /usr/share/nginx/html
# Locales shipped with the image — optionally overridden by a volume mount.
COPY locales /usr/share/nginx/html/locales
# nginx:alpine processes /etc/nginx/templates/*.conf.template with envsubst
# at container start, substituting env vars like ${FIREFLY_URL} and ${LOGGER_HOST}.
COPY nginx.conf /etc/nginx/templates/default.conf.template
# Startup script: resolves FIREFLY_URL (env var, else the server saved in the
# config volume) and generates /env-config.js. A .envsh so its FIREFLY_URL
# export reaches the envsubst step that fills nginx's /ff/ proxy_pass.
COPY 10-lumify-env.envsh /docker-entrypoint.d/10-lumify-env.envsh
RUN chmod +x /docker-entrypoint.d/10-lumify-env.envsh

# Bundled logger service — started by entrypoint.d before nginx so envsubst runs first.
COPY logger-service/index.js /app/index.js
COPY 15-lumify-logger.sh /docker-entrypoint.d/15-lumify-logger.sh
RUN chmod +x /docker-entrypoint.d/15-lumify-logger.sh

RUN mkdir -p /config/logs /config/exports /config/backups

# Default: logger runs on localhost inside the same container.
# Override with LOGGER_HOST=<hostname> when running a separate logger container.
ENV LOGGER_HOST=127.0.0.1

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
