#!/usr/bin/env node
import fs from "node:fs";
import http from "node:http";
import readline from "node:readline";
import { google } from "googleapis";

if (fs.existsSync(".env.local")) {
  for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0 && !process.env[trimmed.slice(0, eq)]) {
      process.env[trimmed.slice(0, eq)] = trimmed.slice(eq + 1).replace(/^"|"$/g, "");
    }
  }
}

const CLIENT_ID = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
const CLIENT_SECRET = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
const REDIRECT_URI =
  process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim() || "http://localhost:3333/oauth2callback";

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error(
    "Missing GOOGLE_OAUTH_CLIENT_ID or GOOGLE_OAUTH_CLIENT_SECRET in environment."
  );
  process.exit(1);
}

const oauth2Client = new google.auth.OAuth2(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);

const authUrl = oauth2Client.generateAuthUrl({
  access_type: "offline",
  prompt: "consent",
  scope: ["https://www.googleapis.com/auth/drive.file"],
});

console.log("\n1) Sign in with the PAHAL club @gmail.com account at this URL:\n");
console.log(authUrl);
console.log("\n2) Waiting on", REDIRECT_URI, "for Google callback (or paste the ?code= value below)...\n");

async function exchange(code) {
  const { tokens } = await oauth2Client.getToken(code.trim());
  if (!tokens.refresh_token) {
    console.error(
      "No refresh_token returned. Revoke app access in Google Account Security and retry with prompt=consent."
    );
    process.exit(1);
  }
  console.log("\n=== ADD THIS TO .env.local AND VERCEL ENV VARS ===");
  console.log(`GOOGLE_DRIVE_REFRESH_TOKEN=${tokens.refresh_token}`);
  console.log("===================================================\n");
  process.exit(0);
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || "/", REDIRECT_URI);
    if (reqUrl.pathname === "/oauth2callback") {
      const code = reqUrl.searchParams.get("code");
      const err = reqUrl.searchParams.get("error");
      if (err) {
        res.writeHead(400, { "Content-Type": "text/plain" });
        res.end(`OAuth error: ${err}`);
        process.exit(1);
      }
      if (code) {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end("<h2>Google Drive authorized. You can close this tab and check your terminal.</h2>");
        server.close();
        await exchange(code);
        return;
      }
    }
    res.writeHead(404);
    res.end();
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
});

const port = Number(new URL(REDIRECT_URI).port) || 3333;
server.listen(port, "127.0.0.1");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});
rl.on("line", async (line) => {
  if (line.trim()) {
    server.close();
    await exchange(line.trim());
  }
});
