import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminContext } from "@/lib/auth";
import { actorFromProfile, logAudit } from "@/lib/audit";
import {
  CLOUDINARY_ALLOWED_FORMATS,
  validateUploadImageInput,
} from "@/lib/cloudinary";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";

const ALLOWED_FOLDERS: Record<string, string> = {
  events: "pahal/events",
  team: "pahal/team",
  general: "pahal/general",
};

const UPLOAD_SIGN_RATE_LIMIT = 20;
const UPLOAD_SIGN_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export async function POST(request: Request) {
  const adminCtx = await getAdminContext();
  if (!adminCtx) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const clientIp = getClientIpFromHeaders(request.headers);
  const rateLimit = checkRateLimit(
    `admin-upload-image:${adminCtx.user.id}:${clientIp}`,
    UPLOAD_SIGN_RATE_LIMIT,
    UPLOAD_SIGN_WINDOW_MS
  );
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many upload requests. Please wait before trying again." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      }
    );
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  const missingVars = [
    !cloudName && "CLOUDINARY_CLOUD_NAME",
    !apiKey && "CLOUDINARY_API_KEY",
    !apiSecret && "CLOUDINARY_API_SECRET",
  ].filter(Boolean) as string[];

  if (missingVars.length > 0) {
    return NextResponse.json(
      {
        error: `Cloudinary image upload is not configured yet. Missing in deployment environment: ${missingVars.join(", ")}.`,
      },
      { status: 503 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    folder?: unknown;
    fileType?: unknown;
    fileName?: unknown;
    fileSize?: unknown;
    previousUrl?: unknown;
  };

  const validation = validateUploadImageInput({
    fileType: body.fileType,
    fileName: body.fileName,
    fileSize: body.fileSize,
  });
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const folderKey = String(body.folder ?? "general")
    .trim()
    .toLowerCase();
  const folder = ALLOWED_FOLDERS[folderKey] ?? ALLOWED_FOLDERS.general;

  const previousUrl =
    typeof body.previousUrl === "string" && body.previousUrl.trim().length > 0
      ? body.previousUrl.trim()
      : null;

  const timestamp = Math.floor(Date.now() / 1000);
  // Cloudinary requires signed parameters sorted alphabetically
  const paramsToSign = `allowed_formats=${CLOUDINARY_ALLOWED_FORMATS}&folder=${folder}&timestamp=${timestamp}`;
  const signature = crypto
    .createHash("sha1")
    .update(`${paramsToSign}${apiSecret}`)
    .digest("hex");

  const isReplace = previousUrl !== null;
  await logAudit({
    actor: actorFromProfile(adminCtx.profile, adminCtx.user),
    action: isReplace ? "image.replace" : "image.upload",
    entityType: "media",
    entityId: folder,
    summary: isReplace
      ? `Authorized replacement image upload in ${folder}`
      : `Authorized image upload in ${folder}`,
    metadata: {
      folder,
      fileName: validation.fileName,
      fileType: validation.fileType,
      fileSize: validation.fileSize,
      allowedFormats: CLOUDINARY_ALLOWED_FORMATS,
      previousUrl,
    },
    requestHeaders: request.headers,
  });

  return NextResponse.json({
    cloudName,
    apiKey,
    timestamp,
    signature,
    folder,
    allowedFormats: CLOUDINARY_ALLOWED_FORMATS,
  });
}
