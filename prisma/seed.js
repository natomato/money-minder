// Seed script. Plain JS (no TS tooling) so it can run in the production
// image with nothing but node + the runtime dependencies.
//
// Locally: npm run setup (or npx prisma db seed)
// Deployed: start.sh runs it when SEED_ON_BOOT=1 (staging only)
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

// Keep PALETTE in sync with app/utils/palette.ts. Duplicated here so the seed
// has no dependency on app source, which is not shipped in the production
// image.
const PALETTE = {
  SKY_BLUE: "SKY_BLUE",
  PURPLE: "PURPLE",
  RED: "RED",
  GREEN: "GREEN",
  ORANGE: "ORANGE",
  YELLOW: "YELLOW",
  DEFAULT: "DEFAULT",
};

const prisma = new PrismaClient();

async function generateUser(name) {
  const email = `${name}@test.run`;
  const password = await bcrypt.hash(`${name}iscool`, 10);

  return await prisma.user.create({
    data: {
      email,
      password: {
        create: {
          hash: password,
        },
      },
    },
  });
}

async function deleteUsers() {
  // cleanup the existing database
  await prisma.user
    .deleteMany({ where: { email: { contains: "test.run" } } })
    .catch(() => {
      // no worries if it doesn't exist yet
    });
}

async function seed() {
  await deleteUsers();
  const alice = await generateUser("alice");
  await generateUser("bob");

  const scenario = await prisma.scenario.create({
    data: {
      name: "Living without the Pension",
      startingBalance: 200000,
      ownerId: alice.id,
    },
  });
  const scenarioId = scenario.id;

  // The timeline runs at "Now" through "Last Person dies", the latest of the
  // People's death Moments.
  await prisma.moment.create({
    data: {
      name: "Now",
      year: 2024,
      color: PALETTE.DEFAULT,
      timeline: "now",
      scenarioId,
    },
  });
  const deathMoment = async (name, birthYear, year, color) => {
    const person = await prisma.person.create({
      data: { name, birthYear, scenarioId },
    });
    return prisma.moment.create({
      data: {
        name: `${name} dies`,
        year,
        color,
        deathOfId: person.id,
        scenarioId,
      },
    });
  };
  const aliceDies = await deathMoment("Alice", 1952, 2040, PALETTE.DEFAULT);
  const bobDies = await deathMoment("Bob", 1950, 2025, PALETTE.RED);
  await prisma.moment.create({
    data: {
      name: "Last Person dies",
      rule: "latest",
      color: PALETTE.DEFAULT,
      timeline: "lastPersonDies",
      scenarioId,
      sources: {
        create: [aliceDies, bobDies].map((m) => ({ sourceMomentId: m.id })),
      },
    },
  });

  const landSale = await prisma.moment.create({
    data: {
      name: "Cleveland Sold",
      year: 2026,
      color: PALETTE.SKY_BLUE,
      scenarioId,
    },
  });

  // A Year typed for a Stream becomes a Simple Moment created for it, named
  // after the Stream and the side.
  const createdFor = (streamName, side, year, color) =>
    prisma.moment.create({
      data: {
        name: `${streamName} ${side === "start" ? "starts" : "stops"}`,
        year,
        color,
        createdForStream: true,
        scenarioId,
      },
    });

  // A one-off amount: starts and stops at the same Moment, so one Year.
  await prisma.stream.create({
    data: {
      name: "Cleveland Sale",
      amountPerYear: 80000,
      direction: "income",
      color: PALETTE.SKY_BLUE,
      startKind: "moment",
      startMomentId: landSale.id,
      stopKind: "moment",
      stopMomentId: landSale.id,
      scenarioId,
    },
  });

  // The buyer pays off the land over 8 Years from the sale.
  await prisma.stream.create({
    data: {
      name: "Loan Payments",
      amountPerYear: 36000,
      direction: "income",
      color: PALETTE.RED,
      startKind: "moment",
      startMomentId: landSale.id,
      stopKind: "length",
      stopLength: 8,
      scenarioId,
    },
  });

  await prisma.stream.create({
    data: {
      name: "Pension",
      amountPerYear: 80000,
      direction: "income",
      color: PALETTE.PURPLE,
      startKind: "moment",
      startMomentId: (
        await createdFor("Pension", "start", 2024, PALETTE.PURPLE)
      ).id,
      stopKind: "moment",
      stopMomentId: bobDies.id,
      scenarioId,
    },
  });

  // Living Expenses for two people really run until the first Person dies,
  // which a Calculated Moment ("earliest of") will model.
  await prisma.stream.create({
    data: {
      name: "Living Expenses",
      amountPerYear: 60000,
      direction: "expense",
      color: PALETTE.ORANGE,
      startKind: "moment",
      startMomentId: (
        await createdFor("Living Expenses", "start", 2024, PALETTE.ORANGE)
      ).id,
      stopKind: "moment",
      stopMomentId: (
        await createdFor("Living Expenses", "stop", 2040, PALETTE.ORANGE)
      ).id,
      scenarioId,
    },
  });

  // The last 3 Years of Bob's life.
  await prisma.stream.create({
    data: {
      name: "Bob's Long Term Care Expenses",
      amountPerYear: 120000,
      direction: "expense",
      color: PALETTE.GREEN,
      startKind: "length",
      startLength: 3,
      stopKind: "moment",
      stopMomentId: bobDies.id,
      scenarioId,
    },
  });

  console.log(`Database has been seeded. 🌱`);
}

seed()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
