# Production image for the Next.js frontend. Built by deploy/docker-compose.prod.yml.
# API_BASE_URL is read by next.config.ts at BUILD time (the /backend rewrite is compiled into the server), so it is a
# build argument; inside the compose network the API is http://api:8080/api.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-bookworm-slim AS build
WORKDIR /app
ARG API_BASE_URL=http://api:8080/api
ARG NEXT_PUBLIC_SITE_URL=https://www.theprojectsolution.in
ARG NEXT_PUBLIC_WHATSAPP_NUMBER=
ARG NEXT_PUBLIC_UPLOAD_MAX_FILES=8
ARG NEXT_PUBLIC_UPLOAD_MAX_FILE_MB=10
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=
ENV API_BASE_URL=$API_BASE_URL NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_UPLOAD_MAX_FILES=$NEXT_PUBLIC_UPLOAD_MAX_FILES NEXT_PUBLIC_UPLOAD_MAX_FILE_MB=$NEXT_PUBLIC_UPLOAD_MAX_FILE_MB NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY \
    NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
# An empty WhatsApp argument keeps the built-in default number.
RUN if [ -n "$NEXT_PUBLIC_WHATSAPP_NUMBER" ]; then echo "NEXT_PUBLIC_WHATSAPP_NUMBER=$NEXT_PUBLIC_WHATSAPP_NUMBER" > .env.production.local; fi
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN groupadd --system --gid 10002 web && useradd --system --uid 10002 --gid web web
COPY --from=build --chown=web:web /app/.next/standalone ./
COPY --from=build --chown=web:web /app/.next/static ./.next/static
COPY --from=build --chown=web:web /app/public ./public
USER web
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
