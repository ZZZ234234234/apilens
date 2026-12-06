# syntax=docker/dockerfile:1

# Two-stage build. The site is static-ish: the catalog is JSON on disk, there is
# no database, so the runtime image needs node plus the built output and nothing
# else.

FROM node:22-alpine AS builder
WORKDIR /app

# pnpm is the package manager the lockfile targets.
RUN corepack enable

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
# Standalone output is what the runtime stage copies from. It needs symlink
# support, which Linux containers have.
ENV NEXT_OUTPUT_STANDALONE=1
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Set this to your public origin so canonical URLs, the sitemap and JSON-LD point
# at the right place. Override at run time with -e.
ENV NEXT_PUBLIC_SITE_URL=http://localhost:3000

RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

# The catalog is read from disk at request time, so data/ must be in the image.
COPY --from=builder /app/public ./public
COPY --from=builder /app/data ./data
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

CMD ["node", "server.js"]
