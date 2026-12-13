// Shared by the migration tests: a database stored the way it was before one
// migration, then migrated to today's schema so today's Prisma client reads it.
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { PrismaClient } from "@prisma/client";

const MIGRATIONS = join(__dirname, "..", "prisma", "migrations");

function migrationSql(name: string) {
  return readFileSync(join(MIGRATIONS, name, "migration.sql"), "utf8");
}

/**
 * A fresh database with every migration before `migration`, the rows
 * `storeBefore` writes in that older schema, then `migration` and every later
 * one. Returns a Prisma client on the result; the client and the database are
 * removed when the test finishes.
 */
export function storeThenMigrate(
  migration: string,
  storeBefore: (db: DatabaseSync) => void,
): PrismaClient {
  if (!existsSync(join(MIGRATIONS, migration))) {
    throw new Error(`No migration named ${migration}`);
  }
  const dir = mkdtempSync(join(tmpdir(), "migration-"));
  const file = join(dir, "data.db");
  const names = readdirSync(MIGRATIONS)
    .filter((name) => /^\d/.test(name))
    .sort();

  const db = new DatabaseSync(file);
  for (const name of names.filter((name) => name < migration)) {
    db.exec(migrationSql(name));
  }
  storeBefore(db);
  for (const name of names.filter((name) => name >= migration)) {
    db.exec(migrationSql(name));
  }
  db.close();

  const prisma = new PrismaClient({ datasourceUrl: `file:${file}` });
  onTestFinished(async () => {
    await prisma.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  });
  return prisma;
}
