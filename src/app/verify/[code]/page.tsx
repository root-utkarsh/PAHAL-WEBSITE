import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Download,
  ShieldAlert,
} from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { maskQid } from "@/lib/certificates/constants";
import type { CertSnapshot } from "@/lib/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Verify Certificate | PAHAL — Ek Nanha Kadam",
  description: "Verify authenticity of an issued PAHAL student volunteer certificate.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function VerifyCertificatePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code: rawCode } = await params;
  const code = decodeURIComponent(rawCode).trim().toUpperCase();

  let statusKind: "verified" | "revoked" | "invalid" = "invalid";
  let snapshot: CertSnapshot | null = null;
  let displayCode = code;

  if (/^PAHAL-[0-9]{4}-[A-Z0-9]{6,16}$/.test(code)) {
    const admin = createAdminClient();
    const { data } = await admin
      .from("event_registrations")
      .select("certificate_code, cert_status, cert_snapshot")
      .eq("certificate_code", code)
      .maybeSingle();

    if (data && data.cert_snapshot) {
      displayCode = data.certificate_code || code;
      if (data.cert_status === "sent") {
        statusKind = "verified";
        snapshot = data.cert_snapshot as CertSnapshot;
      } else if (data.cert_status === "revoked") {
        statusKind = "revoked";
        snapshot = data.cert_snapshot as CertSnapshot;
      }
    }
  }

  return (
    <main className="min-h-screen bg-[#FFF0F5] flex flex-col items-center justify-center p-4 py-12">
      <div className="w-full max-w-xl mb-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#880E4F] hover:text-[#FF8DA1] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to PAHAL Home
        </Link>
      </div>

      <Card className="w-full max-w-xl bg-white border border-[#FF8DA1]/30 shadow-xl rounded-tl-[52px] rounded-br-[52px] rounded-tr-2xl rounded-bl-2xl overflow-hidden">
        <CardHeader className="bg-[#880E4F] text-white text-center py-8 px-6">
          <div className="mx-auto mb-3 h-14 w-14 rounded-full bg-white/15 flex items-center justify-center">
            {statusKind === "verified" ? (
              <CheckCircle2 className="h-8 w-8 text-emerald-300" aria-hidden="true" />
            ) : statusKind === "revoked" ? (
              <ShieldAlert className="h-8 w-8 text-rose-300" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-8 w-8 text-amber-300" aria-hidden="true" />
            )}
          </div>
          <p className="text-xs uppercase tracking-widest text-[#FF8DA1] font-semibold">
            PAHAL — Ek Nanha Kadam • Certificate Verification
          </p>
          <CardTitle className="font-[family-name:var(--font-heading)] text-3xl mt-1">
            {statusKind === "verified"
              ? "Verified Certificate"
              : statusKind === "revoked"
                ? "Certificate Revoked"
                : "Certificate Not Found"}
          </CardTitle>
          <CardDescription className="text-white/80">
            {statusKind === "verified"
              ? "This certificate is authentic and issued by PAHAL, Quantum University."
              : statusKind === "revoked"
                ? "This certificate has been revoked by PAHAL administrators and is no longer valid."
                : "No valid issued certificate matches this verification ID."}
          </CardDescription>
        </CardHeader>

        <CardContent className="p-6 sm:p-8 space-y-6">
          {statusKind === "invalid" || !snapshot ? (
            <div className="text-center space-y-3 py-4">
              <Badge className="bg-amber-100 text-amber-800 border-amber-200 font-mono">
                ID: {displayCode || "—"}
              </Badge>
              <p className="text-sm text-muted-foreground">
                Double-check the Certificate ID or scan the QR code printed on the official PDF.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 flex-wrap border-b border-stone-100 pb-4">
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">
                    Recipient Name
                  </p>
                  <p className="font-[family-name:var(--font-heading)] text-2xl font-bold text-[#880E4F]">
                    {snapshot.full_name}
                  </p>
                </div>
                {statusKind === "verified" ? (
                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
                    Valid &amp; Active
                  </Badge>
                ) : (
                  <Badge className="bg-rose-100 text-rose-800 border-rose-200">
                    Revoked
                  </Badge>
                )}
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Certificate ID</dt>
                  <dd className="font-mono font-semibold text-[#880E4F]">
                    {displayCode}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">University QID</dt>
                  <dd className="font-mono font-semibold">
                    {maskQid(snapshot.qid)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Course</dt>
                  <dd className="font-medium">{snapshot.course}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Batch</dt>
                  <dd className="font-medium">{snapshot.batch}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Event</dt>
                  <dd className="font-semibold text-[#880E4F] flex items-center gap-1.5">
                    <Award className="h-4 w-4 text-[#FF8DA1] shrink-0" aria-hidden="true" />
                    {snapshot.event_title}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Event Date</dt>
                  <dd className="font-medium">{snapshot.event_date}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Issue Date</dt>
                  <dd className="font-medium">{snapshot.issue_date}</dd>
                </div>
              </dl>

              {statusKind === "verified" && (
                <div className="pt-2">
                  <a href={`/api/certificates/download/${encodeURIComponent(displayCode)}`}>
                    <Button className="w-full bg-[#880E4F] hover:bg-[#880E4F]/90 text-white rounded-xl h-11">
                      <Download className="mr-2 h-4 w-4" aria-hidden="true" />
                      Download Official Certificate PDF
                    </Button>
                  </a>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
