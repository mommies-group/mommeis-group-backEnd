import "./config/env.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

import prisma from "./config/database.js";
import authRoutes from "./routes/auth.routes.js";
import motherRoutes from "./routes/mother.routes.js";
import specialistRoutes from "./routes/specialist.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";

const app = express();

app.use(helmet());
app.use(cors({ origin:"*"}));
app.use(express.json());
app.use(morgan("dev"));

app.get("/", (req, res) => {
  res.json({ success: true, message: "Welcome to MindBloom API" });
});

app.get("/api/health", (req, res) => {
  res.json({ success: true, message: "MindBloom API is running" });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/mother", motherRoutes);
app.use("/api/v1/specialist", specialistRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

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
