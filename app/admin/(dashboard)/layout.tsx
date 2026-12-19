import { Suspense, type ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminShellSkeleton } from "@/components/admin/AdminSkeletons";
import { requireAdminPage } from "@/lib/admin/auth";

/**
 * Resolves the admin session + database role inside Suspense, then renders the
 * dashboard shell. Every protected page also calls `requireAdminPage()`
 * itself before reading privileged data.
 */
async function AdminShellContent({ children }: { children: ReactNode }) {
  const admin = await requireAdminPage();
  return (
    <AdminShell admin={{ name: admin.name, email: admin.email }}>
      {children}
    </AdminShell>
  );
}

export default function AdminDashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense fallback={<AdminShellSkeleton />}>
      <AdminShellContent>{children}</AdminShellContent>
    </Suspense>
  );
}
