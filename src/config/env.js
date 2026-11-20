import dotenv from "dotenv";

dotenv.config();

export const jitsiConfig = {
  domain: process.env.JITSI_DOMAIN || "meet.jit.si",
  appId: process.env.JITSI_APP_ID || "",
  appSecret: process.env.JITSI_APP_SECRET || "",
};
