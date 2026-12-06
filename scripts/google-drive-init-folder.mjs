#!/usr/bin/env node
import fs from "node:fs";
import { google } from "googleapis";

function loadEnvLocal() {
  if (!fs.existsSync(".env.local")) return;
  for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0 && !process.env[trimmed.slice(0, eq)]) {
      process.env[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
    }
  }
}

loadEnvLocal();

const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
const refreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim();
const folderName = process.argv[2] || "PAHAL Certificates Archive";

if (!clientId || !clientSecret || !refreshToken) {
  console.error(
    "Missing GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, or GOOGLE_DRIVE_REFRESH_TOKEN."
  );
  process.exit(1);
}

const auth = new google.auth.OAuth2(clientId, clientSecret);
auth.setCredentials({ refresh_token: refreshToken });

const drive = google.drive({ version: "v3", auth });

const existing = await drive.files.list({
  q: `name = '${folderName.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  fields: "files(id, name)",
  pageSize: 5,
});

let folderId = existing.data.files?.[0]?.id;

if (!folderId) {
  const created = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
    },
    fields: "id, name",
  });
  folderId = created.data.id;
  console.log(`Created private root folder "${created.data.name}".`);
} else {
  console.log(`Found existing app-created folder "${folderName}".`);
}

console.log("\n=== ADD THIS TO .env.local AND VERCEL ENV VARS ===");
console.log(`GOOGLE_DRIVE_ROOT_FOLDER_ID=${folderId}`);
console.log("===================================================\n");
