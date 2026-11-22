import prisma from "../src/config/database.js";
import { seedSystemActivities } from "./systemActivities.js";

try {
  const count = await prisma.$transaction((tx) => seedSystemActivities(tx));
  console.log(`System activity seed complete: ${count} activities are up to date.`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
