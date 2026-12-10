// One-off CLI to create a user, e.g. the production smoke-test user.
// Ships in the production image (prisma/ is copied), so it can be run on a
// deployed machine:
//
//   fly ssh console --app <app> -C "node /myapp/prisma/create-user.js <email> <password>"
//
// Idempotent: does nothing if the user already exists.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const [email, password] = process.argv.slice(2);
if (!email || !password) {
  console.error("usage: node prisma/create-user.js <email> <password>");
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`user ${email} already exists, nothing to do`);
  } else {
    await prisma.user.create({
      data: {
        email,
        password: {
          create: { hash: await bcrypt.hash(password, 10) },
        },
      },
    });
    console.log(`user ${email} created`);
  }
} finally {
  await prisma.$disconnect();
}
