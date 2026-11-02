#!/usr/bin/env bash
# One-time: make Postgres 18 copy template databases with filesystem clones (instant, copy-on-write).
# Requires the data directory on XFS (reflink=1) or ZFS. Run as a superuser on the control-plane box.
set -euo pipefail
psql -c "ALTER SYSTEM SET file_copy_method = 'clone';"
psql -c "SELECT pg_reload_conf();"

# Per project: build a golden template from a PII-scrubbed snapshot, then lock it as a template.
#   createdb alpha_golden && pg_restore -d alpha_golden alpha_scrubbed.dump
#   psql -c "ALTER DATABASE alpha_golden WITH IS_TEMPLATE true ALLOW_CONNECTIONS false;"
# Test:  time psql -c 'CREATE DATABASE t1 TEMPLATE alpha_golden STRATEGY FILE_COPY;'
