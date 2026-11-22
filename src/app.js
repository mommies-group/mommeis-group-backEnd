import "./config/env.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

import activityRoutes from "./routes/activityLibrary.routes.js";
import authRoutes from "./routes/auth.routes.js";
import clinicalNoteRoutes from "./routes/clinicalNote.routes.js";
import motherRoutes from "./routes/mother.routes.js";
import specialistRoutes from "./routes/specialist.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";

const app = express();

app.use(helmet());
app.use(cors({ origin: "*" }));
app.use(express.json());
if (process.env.NODE_ENV !== "test") {
  app.use(morgan("dev"));
}

app.get("/", (req, res) => {
  res.json({ success: true, message: "Welcome to MindBloom API" });
});

app.get("/api/health", (req, res) => {
  res.json({ success: true, message: "MindBloom API is running" });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/mother", motherRoutes);
app.use("/api/v1/mothers", motherRoutes);
app.use("/api/v1/specialist", specialistRoutes);
app.use("/api/v1/specialists", specialistRoutes);
app.use("/api/v1/activities", activityRoutes);
app.use("/api/activities", activityRoutes);
app.use("/api/v1/clinical-notes", clinicalNoteRoutes);
app.use("/api/clinical-notes", clinicalNoteRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
