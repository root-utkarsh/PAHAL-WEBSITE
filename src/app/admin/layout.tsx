import { requireAdminOrRedirect } from "@/lib/auth";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireAdminOrRedirect();

  return <AdminShell adminEmail={profile.email}>{children}</AdminShell>;
}
