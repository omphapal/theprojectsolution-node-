# Production image for the whole site: the Next.js pages and the built-in Node.js API (backend-node/), one process.
# Built by deploy/docker-compose.prod.yml (VPS option). Hostinger does not use this file: it builds from the repository.
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-bookworm-slim AS build
WORKDIR /app
ARG NEXT_PUBLIC_SITE_URL=https://www.theprojectsolution.in
ARG NEXT_PUBLIC_WHATSAPP_NUMBER=
ARG NEXT_PUBLIC_UPLOAD_MAX_FILES=8
ARG NEXT_PUBLIC_UPLOAD_MAX_FILE_MB=10
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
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
# The uploads volume is mounted at STORAGE_LOCATION; the folder exists in the image so a new volume gets this owner.
RUN groupadd --system --gid 10002 web && useradd --system --uid 10002 --gid web web \
 && mkdir -p /var/lib/project-solution/storage && chown web:web /var/lib/project-solution/storage
# The standalone output includes the migrations and the catalogue dataset (outputFileTracingIncludes in next.config.ts).
COPY --from=build --chown=web:web /app/.next/standalone ./
COPY --from=build --chown=web:web /app/.next/static ./.next/static
COPY --from=build --chown=web:web /app/public ./public
COPY --from=build --chown=web:web /app/backend-node/scripts/container-start.mjs ./container-start.mjs
USER web
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/backend/actuator/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Loads Docker secret files (/run/secrets/*) into the environment, then runs server.js.
CMD ["node", "container-start.mjs"]
