# Scraper image: runs migrations, then the pipeline once, then exits (cron starts it daily).
# node:22-slim is multi-arch, so it also builds on the Oracle free-tier ARM (arm64) server.
# ponytail: single stage — tsx runs the TypeScript directly, so there is no build output to copy.
FROM node:22-slim
# openssl: Prisma's migration engine needs it on Debian slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && npm install -g pnpm@11.20.0 \
 && mkdir /app && chown node:node /app
WORKDIR /app
USER node

# Dependencies first, so code changes don't reinstall everything
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY --chown=node:node apps/scraper/package.json apps/scraper/
COPY --chown=node:node packages/db/package.json packages/db/
RUN pnpm install --frozen-lockfile

COPY --chown=node:node . .
# prisma.config.ts reads DATABASE_URL; generate never connects, so a placeholder is enough
RUN DATABASE_URL=postgresql://build@localhost/build pnpm db:generate

ENTRYPOINT ["sh", "apps/scraper/docker-entrypoint.sh"]
