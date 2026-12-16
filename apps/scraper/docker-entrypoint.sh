#!/bin/sh
# Container start: apply pending DB migrations, then run the pipeline.
# Extra arguments pass through, e.g. `... run --rm scraper --source "TopJobs"` or `--reparse`.
set -e
pnpm --filter @internradar/db exec prisma migrate deploy
exec pnpm exec tsx apps/scraper/src/pipeline/run.ts "$@"
