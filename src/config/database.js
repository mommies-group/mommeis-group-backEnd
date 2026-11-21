import "./env.js";
import { PrismaClient, Prisma } from "../prisma-client/index.js";

const prisma = new PrismaClient();

export { Prisma, PrismaClient };
export default prisma;
