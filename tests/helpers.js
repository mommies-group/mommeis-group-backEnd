import http from "node:http";
import app from "../src/app.js";
import prisma from "../src/config/database.js";

let server;
let baseUrl;
let specialistToken;
let secondSpecialistToken;
let motherToken;
let secondMotherToken;

export const setupTestServer = async () => {
  if (server) return { baseUrl, specialistToken, secondSpecialistToken, motherToken, secondMotherToken };

  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });

  // Login specialist
  const specRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "specialist@mindbloom.test",
      password: "Password123!",
    }),
  });
  const specData = await specRes.json();
  specialistToken = specData.data.token;

  // Login second specialist
  const spec2Res = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "omar.haddad@mindbloom.test",
      password: "Password123!",
    }),
  });
  const spec2Data = await spec2Res.json();
  secondSpecialistToken = spec2Data.data.token;

  // Login mother 1
  const m1Res = await fetch(`${baseUrl}/api/v1/auth/mother/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "nora.bennett@example.test",
      password: "Password123!",
    }),
  });
  const m1Data = await m1Res.json();
  motherToken = m1Data.data.token;

  // Login mother 2
  const m2Res = await fetch(`${baseUrl}/api/v1/auth/mother/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "elena.carter@example.test",
      password: "Password123!",
    }),
  });
  const m2Data = await m2Res.json();
  secondMotherToken = m2Data.data.token;

  return { baseUrl, specialistToken, secondSpecialistToken, motherToken, secondMotherToken };
};

export const closeTestServer = async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
    server = null;
  }
};

export const apiRequest = async (url, options = {}) => {
  const fullUrl = url.startsWith("http") ? url : `${baseUrl}${url}`;
  const response = await fetch(fullUrl, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const body = await response.json().catch(() => null);
  return { status: response.status, body };
};
