import "server-only";

import { Readable } from "node:stream";
import { google } from "googleapis";

export class DriveAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DriveAuthError";
  }
}

function getDriveConfig() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim();
  const rootFolderId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID?.trim();

  if (!clientId || !clientSecret || !refreshToken || !rootFolderId) {
    throw new DriveAuthError(
      "Missing Google Drive credentials (GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_DRIVE_REFRESH_TOKEN, GOOGLE_DRIVE_ROOT_FOLDER_ID)."
    );
  }

  return { clientId, clientSecret, refreshToken, rootFolderId };
}

function getDriveClient() {
  const { clientId, clientSecret, refreshToken, rootFolderId } = getDriveConfig();
  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret);
  oauth2Client.setCredentials({ refresh_token: refreshToken });

  const drive = google.drive({ version: "v3", auth: oauth2Client });
  return { drive, rootFolderId };
}

function extractDriveErrorInfo(err: unknown): {
  status?: number;
  message: string;
  isAuthError: boolean;
} {
  const e = err as {
    status?: number;
    code?: number;
    message?: string;
    response?: {
      status?: number;
      data?: { error?: string; error_description?: string; message?: string };
    };
  };
  const status = e?.response?.status ?? e?.status ?? (typeof e?.code === "number" ? e.code : undefined);
  const oauthError = e?.response?.data?.error;
  const msg =
    e?.response?.data?.error_description ||
    e?.response?.data?.message ||
    e?.message ||
    "Google Drive error";

  const isAuthError =
    oauthError === "invalid_grant" ||
    oauthError === "unauthorized_client" ||
    oauthError === "invalid_client" ||
    status === 401 ||
    status === 403 ||
    msg.toLowerCase().includes("invalid_grant");

  return { status, message: oauthError ? `${oauthError}: ${msg}` : msg, isAuthError };
}

function wrapDriveError(err: unknown): Error {
  if (err instanceof DriveAuthError) return err;
  const info = extractDriveErrorInfo(err);
  if (info.isAuthError) {
    return new DriveAuthError(
      `Google Drive authorization failed (${info.message}). Refresh token may be expired or revoked.`
    );
  }
  return new Error(info.message);
}

/**
 * Verifies OAuth2 refresh token works and app has access to the root archive folder.
 */
export async function verifyDriveAccess(): Promise<void> {
  try {
    const { drive, rootFolderId } = getDriveClient();
    const res = await drive.files.get({
      fileId: rootFolderId,
      fields: "id, name, trashed",
    });
    if (res.data.trashed) {
      throw new DriveAuthError(
        "Configured GOOGLE_DRIVE_ROOT_FOLDER_ID points to a trashed folder."
      );
    }
  } catch (err) {
    throw wrapDriveError(err);
  }
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

/**
 * Formats an event subfolder name cleanly for Google Drive (e.g. `2026-12-15 - Ankuran 2026`).
 */
export function formatEventFolderName(
  eventTitle?: string | null,
  eventDate?: string | null
): string {
  const cleanTitle = (eventTitle || "PAHAL Event")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\/\\<>:"|?*]+/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
  const safeTitle = cleanTitle || "PAHAL Event";
  const cleanDate = (eventDate || "").trim();
  return cleanDate ? `${cleanDate} - ${safeTitle}` : safeTitle;
}

async function ensureSubfolder(
  drive: ReturnType<typeof google.drive>,
  parentId: string,
  folderName: string
): Promise<string> {
  const escapedName = escapeDriveQueryValue(folderName);
  const listRes = await drive.files.list({
    q: `name = '${escapedName}' and '${parentId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: "files(id, name)",
    spaces: "drive",
    pageSize: 5,
  });

  const existing = listRes.data.files?.[0];
  if (existing?.id) return existing.id;

  const created = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
      parents: [parentId],
    },
    fields: "id",
  });

  if (!created.data.id) {
    throw new Error(`Drive created folder "${folderName}" without returning an id.`);
  }
  return created.data.id;
}

/**
 * Finds or creates `<year>` (and `<event_date> - <event_title>` when provided)
 * inside `GOOGLE_DRIVE_ROOT_FOLDER_ID`.
 */
export async function ensureCertificateFolder(options: {
  year: number;
  eventTitle?: string | null;
  eventDate?: string | null;
}): Promise<string> {
  try {
    const { drive, rootFolderId } = getDriveClient();
    const yearFolderId = await ensureSubfolder(
      drive,
      rootFolderId,
      String(options.year)
    );

    if (!options.eventTitle?.trim() && !options.eventDate?.trim()) {
      return yearFolderId;
    }

    const eventFolderName = formatEventFolderName(
      options.eventTitle,
      options.eventDate
    );
    return await ensureSubfolder(drive, yearFolderId, eventFolderName);
  } catch (err) {
    throw wrapDriveError(err);
  }
}

/**
 * Finds or creates a subfolder named `<year>` inside `GOOGLE_DRIVE_ROOT_FOLDER_ID`.
 */
export async function ensureYearFolder(year: number): Promise<string> {
  return ensureCertificateFolder({ year });
}

/**
 * Uploads a certificate PDF to the target event folder (`<year>/<event_date> - <event_title>`)
 * without creating public permissions. Reuses a pre-resolved `folderId` when provided.
 */
export async function uploadCertificatePdf(options: {
  year: number;
  eventTitle?: string | null;
  eventDate?: string | null;
  folderId?: string;
  filename: string;
  buffer: Buffer;
}): Promise<string> {
  try {
    const { drive } = getDriveClient();
    const folderId =
      options.folderId ||
      (await ensureCertificateFolder({
        year: options.year,
        eventTitle: options.eventTitle,
        eventDate: options.eventDate,
      }));
    const safeName = escapeDriveQueryValue(options.filename);

    const existingList = await drive.files.list({
      q: `name = '${safeName}' and '${folderId}' in parents and trashed = false`,
      fields: "files(id, name)",
      spaces: "drive",
      pageSize: 5,
    });

    const existingFile = existingList.data.files?.[0];
    const media = {
      mimeType: "application/pdf",
      body: Readable.from(options.buffer),
    };

    if (existingFile?.id) {
      const updated = await drive.files.update({
        fileId: existingFile.id,
        media,
        fields: "id",
      });
      return updated.data.id || existingFile.id;
    }

    const created = await drive.files.create({
      requestBody: {
        name: options.filename,
        parents: [folderId],
      },
      media,
      fields: "id",
    });

    if (!created.data.id) {
      throw new Error("Google Drive upload succeeded without returning a file ID.");
    }
    return created.data.id;
  } catch (err) {
    throw wrapDriveError(err);
  }
}

/**
 * Downloads a certificate PDF from Google Drive.
 * Returns `null` ONLY on 404 (not found / trashed) so caller can regenerate from snapshot.
 */
export async function downloadCertificatePdf(
  fileId: string
): Promise<Buffer | null> {
  try {
    const { drive } = getDriveClient();

    const meta = await drive.files.get({
      fileId,
      fields: "id, trashed",
    });
    if (meta.data.trashed) return null;

    const res = await drive.files.get(
      { fileId, alt: "media" },
      { responseType: "arraybuffer" }
    );
    return Buffer.from(res.data as ArrayBuffer);
  } catch (err) {
    const info = extractDriveErrorInfo(err);
    if (info.status === 404) {
      return null;
    }
    throw wrapDriveError(err);
  }
}
