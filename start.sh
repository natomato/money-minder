#!/bin/sh -ex

# This file is how Fly starts the server (configured in fly.toml). Before starting
# the server though, we need to run any prisma migrations that haven't yet been
# run, which is why this file exists in the first place.
# Learn more: https://community.fly.io/t/sqlite-not-getting-setup-properly/4386

npx prisma migrate deploy

# Re-seed demo data on boot when opted in (set SEED_ON_BOOT=1 on the app,
# staging only). Resets the *@test.run demo accounts and the demo chart;
# real user accounts are untouched. Non-fatal so a seed bug can't take
# the app down.
if [ "$SEED_ON_BOOT" = "1" ]; then
  node prisma/seed.js || echo "WARN: seed failed, continuing startup"
fi

npm run start
