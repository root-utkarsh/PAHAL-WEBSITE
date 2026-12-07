import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIpFromHeaders } from "@/lib/rate-limit";
import { getPublicSiteUrl } from "@/lib/certificates/constants";
import { generateCertificatePdf } from "@/lib/certificates/generatePdf";
import {
  downloadCertificatePdf,
  uploadCertificatePdf,
} from "@/lib/certificates/googleDrive";
import type { CertSnapshot } from "@/lib/types/database";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const ip = getClientIpFromHeaders(request.headers);
  const rate = checkRateLimit(`cert:download:${ip}`, 40, 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Too many download requests. Please try again shortly." },
      { status: 429 }
    );
  }

  const { code: rawCode } = await context.params;
  const code = decodeURIComponent(rawCode).trim().toUpperCase();
  if (!/^PAHAL-[0-9]{4}-[A-Z0-9]{6,16}$/.test(code)) {
    return NextResponse.json({ error: "Certificate not found" }, { status: 404 });
  }

  const admin = createAdminClient();
  const { data: reg } = await admin
    .from("event_registrations")
    .select(
      "id, certificate_code, cert_status, drive_file_id, storage_year, cert_snapshot"
    )
    .eq("certificate_code", code)
    .maybeSingle();

  if (!reg || reg.cert_status !== "sent" || !reg.cert_snapshot) {
    return NextResponse.json({ error: "Certificate not available" }, { status: 404 });
  }

  const snapshot = reg.cert_snapshot as CertSnapshot;
  let pdfBuffer: Buffer | null = null;

  if (reg.drive_file_id) {
    try {
      pdfBuffer = await downloadCertificatePdf(reg.drive_file_id);
    } catch (err) {
      console.error("Drive download error, attempting snapshot regeneration:", err);
      pdfBuffer = null;
    }
  }

  // Regenerate from immutable cert_snapshot if Drive file was missing or returned 404
  if (!pdfBuffer) {
    const { origin } = new URL(request.url);
    pdfBuffer = await generateCertificatePdf({
      code,
      snapshot,
      siteUrl: getPublicSiteUrl(origin),
    });

    try {
      const issueYear =
        reg.storage_year ||
        Number(snapshot.issue_date?.slice(0, 4)) ||
        new Date().getUTCFullYear();
      const newDriveFileId = await uploadCertificatePdf({
        year: issueYear,
        eventTitle: snapshot.event_title,
        eventDate: snapshot.event_date,
        filename: `${code}.pdf`,
        buffer: pdfBuffer,
      });

      await admin
        .from("event_registrations")
        .update({
          drive_file_id: newDriveFileId,
          storage_year: issueYear,
        })
        .eq("id", reg.id);
    } catch (reuploadErr) {
      console.error("Drive re-upload after regeneration failed:", reuploadErr);
    }
  }

  return new Response(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${code}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
