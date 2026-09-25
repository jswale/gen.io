#!/bin/sh
set -e
mkdir -p /data/storage
rm -rf /app/.storage
ln -sfn /data/storage /app/.storage
npx prisma migrate deploy
exec "$@"
