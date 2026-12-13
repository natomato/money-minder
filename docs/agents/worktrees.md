# Parallel worktrees

Use a worktree for each ticket when several run at once (e.g. `/implement-spec`). Each worktree is a full, separate app: its own `node_modules`, Prisma client, SQLite database and Playwright port.

## Set one up

From the repo root, with `<name>` like `ticket-42` and `<base>` the branch it builds on (an integration branch such as `spec-28`, or `dev`):

```sh
git worktree add ../mm-worktrees/<name> -b <name> <base>
cd ../mm-worktrees/<name>
cp ../../mm-money-minder/.env .env
npm ci
npx prisma migrate deploy && npx prisma db seed
```

Done when `git merge-base --is-ancestor <base> HEAD` succeeds and `npx vitest --run` passes.

## Give it its own Playwright port

`playwright.config.ts` reuses any server already listening on its port outside CI. Two worktrees on the default port 8811 silently test each other's build. Give each worktree its own port and pass it to every run:

```sh
PORT=88<NN> npm run test:e2e:run
```

## Checks before reporting done

- `npx vitest --run`, `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run db:check`, then Playwright on the worktree's port.
- Run every Playwright spec you added or changed five times, to catch races before they become flakes in CI (where retries hide them): `PORT=88<NN> npx playwright test <spec> --repeat-each=5`.

## Schema changes on parallel branches

- On SQLite, a Prisma migration that alters a table rebuilds it with only the columns its branch knew about. Two branches that change the same table can drop each other's columns, depending on which migration runs last.
- A migration that moves or rewrites data gets a Vitest test: store rows in the old schema with `storeThenMigrate` (`test/migrations.ts`), then check them through today's Prisma client.
- After merging the integration branch in, rename your migration folder so its timestamp sorts after every migration already on the integration branch, then run `npm run db:check`. It fails if the migrations no longer build what `schema.prisma` describes.

## Clean up

```sh
git worktree remove ../mm-worktrees/<name> && git branch -D <name>
```
