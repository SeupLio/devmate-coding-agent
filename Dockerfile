# Production multi-stage Dockerfile for DevMate Coding Agent
FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache git openssl libc6-compat

FROM base AS deps
COPY package.json package-lock.json* prisma ./
RUN npm ci --legacy-peer-deps || npm install --legacy-peer-deps
RUN npx prisma generate

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ENV OPENAI_API_KEY=build-placeholder
ENV OPENAI_MODEL=glm-4-flash
RUN npx prisma generate && npm run build

FROM base AS runner
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs /app/assets ./assets

RUN mkdir -p /app/db /app/workspaces /app/traces \
  && chown -R nextjs:nodejs /app/db /app/workspaces /app/traces

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["sh", "-c", "npx prisma db push --skip-generate && npm run start"]
