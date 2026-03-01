FROM node:20-alpine AS base

# Stage 1: Install dependencies
FROM base AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

# Stage 2: Build with standalone output
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# Stage 3: Minimal production runner
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

# Copy standalone output (minimal traced files — no full node_modules for Next.js app)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Copy plugin files (required by /api/plugins route — outputFileTracingIncludes handles
# in-app tracing, but standalone may not include them at root level for worker/filesystem reads)
COPY --from=builder --chown=nextjs:nodejs /app/src/plugins ./src/plugins

# Copy migration script, drizzle migrations, worker, and shared lib/types
# (tsx worker and migrate scripts run outside Next.js as separate processes)
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts
COPY --from=builder --chown=nextjs:nodejs /app/drizzle ./drizzle
COPY --from=builder --chown=nextjs:nodejs /app/src/workers ./src/workers
COPY --from=builder --chown=nextjs:nodejs /app/src/lib ./src/lib
COPY --from=builder --chown=nextjs:nodejs /app/src/types ./src/types
COPY --from=builder --chown=nextjs:nodejs /app/tsconfig.json ./tsconfig.json

# Copy full node_modules so tsx (production dependency) is available for the
# worker and migration containers that run as separate processes outside Next.js
COPY --from=deps /app/node_modules ./node_modules

USER nextjs
EXPOSE 3000
# Standalone entry point — NOT npm start
CMD ["node", "server.js"]
