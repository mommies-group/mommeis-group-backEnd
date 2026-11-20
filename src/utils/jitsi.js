import jwt from "jsonwebtoken";
import { jitsiConfig } from "../config/env.js";

export const buildRoomName = (bookingId) =>
  `mindbloom-${String(bookingId).replace(/[^a-zA-Z0-9-]/g, "")}`;

export const buildMeetingInfo = ({ booking, specialist }) => {
  const { domain, appId, appSecret } = jitsiConfig;
  const roomName = buildRoomName(booking.id);

  // Without a self-hosted JaaS/Jitsi app, use the public domain without a JWT.
  const token =
    appId && appSecret
      ? jwt.sign(
          {
            iss: appId,
            aud: appId,
            sub: domain,
            exp: Math.floor(Date.now() / 1000) + 60 * 60,
            room: roomName,
            context: {
              user: {
                name: specialist.fullName,
                email: specialist.email,
              },
            },
          },
          appSecret,
          { algorithm: "HS256" },
        )
      : null;

  return {
    domain,
    roomName,
    jwt: token,
    joinUrl: `https://${domain}/${roomName}`,
  };
};
