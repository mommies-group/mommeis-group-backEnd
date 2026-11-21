import "./config/env.js";
import app from "./app.js";
import prisma from "./config/database.js";

const requiredEnv = ["DATABASE_URL", "JWT_SECRET"];

const startServer = async () => {
  const missing = requiredEnv.filter((key) => !process.env[key]);
  if (missing.length) {
    console.error(`Missing required environment variable(s): ${missing.join(", ")}`);
    process.exit(1);
  }

  try {
    await prisma.$connect();
    const port = process.env.PORT || 5000;
    app.listen(port, () => {
      console.log(`MindBloom specialist API listening on port ${port}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
};

startServer();
