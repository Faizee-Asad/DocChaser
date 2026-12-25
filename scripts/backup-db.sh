#!/usr/bin/env bash
# DocChaser — PostgreSQL Backup Helper (AWS Amplify Gen 3)
# Required on the Basic plan ($0/mo), which does not include PITR/automated backups.
#
# Usage:
#   ./scripts/backup-db.sh [production|preview|local] [optional-output-file]
#
# Notes:
# - `aws amplifygen3 db dump` runs `pg_dump` in a container via Docker (no local psql/pg_dump needed).
# - By default, Amplify Gen 3 excludes the managed `auth` schema from dumps so restores work cleanly.
#   User credentials/sessions in `auth` are NOT included in the default dump; store a separate
#   encrypted copy only if you have a documented recovery procedure (direct writes to `auth."user"`
#   are restricted by Amplify Gen 3).
# - Output files are written to `./backups/` (gitignored). Encrypt dumps before off-site storage.

set -euo pipefail

TARGET_ENV="${1:-production}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_DIR="backups"
mkdir -p "${BACKUP_DIR}"

OUT_FILE="${2:-${BACKUP_DIR}/docchaser-${TARGET_ENV}-${TIMESTAMP}.sql}"

if ! command -v aws >/dev/null 2>&1; then
  echo "Error: AWS CLI v2 (aws) is not in PATH." >&2
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "Error: Docker is required by 'aws amplifygen3 db dump' and was not found in PATH." >&2
  exit 1
fi

if [ "${TARGET_ENV}" = "local" ]; then
  echo "Dumping local Amplify Gen 3 database to ${OUT_FILE}..."
  aws amplifygen3 local db dump --output-file "${OUT_FILE}"
else
  echo "Dumping cloud Amplify Gen 3 database (env: ${TARGET_ENV}) to ${OUT_FILE}..."
  aws amplifygen3 db dump --env "${TARGET_ENV}" --output-file "${OUT_FILE}"
fi

echo "Done: ${OUT_FILE}"
echo "Reminder: Backups exclude the managed 'auth' schema by default. Encrypt this file before storing off-site."
