import type { Metadata } from "next";
import { Suspense } from "react";
import { History } from "lucide-react";
import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminPageSkeleton } from "@/components/admin/AdminSkeletons";
import { requireAdminPage } from "@/lib/admin/auth";
import {
  AUDIT_PAGE_SIZE,
  listAdminAuditEntries,
  type AdminAuditEntry,
} from "@/lib/admin/audit-queries";
import { adminCardClass } from "@/lib/admin/styles";
import { formatDateTime } from "@/lib/format";
import { parsePageParam } from "@/lib/pagination";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "سجل النشاط",
  description:
    "سجل قراءة فقط لعمليات الإضافة والتعديل والحذف التي أجراها المديرون وأداة MCP.",
};

const numberFormatter = new Intl.NumberFormat("en-US");

const ACTION_LABELS: Record<string, string> = {
  "order.update": "تحديث طلب",
  "order.verify_deposit": "تأكيد/إلغاء عربون",
  "product.create": "إضافة منتج",
  "product.update": "تعديل منتج",
  "product.delete": "حذف منتج",
  "product_color.save": "حفظ لون منتج",
  "product_color.delete": "حذف لون منتج",
  "variants.save": "حفظ المتغيرات والمخزون",
  "variant.add": "إضافة متغير",
  "variant.update": "تعديل متغير",
  "product_image.save": "حفظ صورة منتج",
  "product_image.upload": "رفع صورة منتج",
  "product_image.delete": "حذف صورة منتج",
  "pattern.create": "إضافة نقش",
  "pattern.update": "تعديل نقش",
  "pattern.delete": "حذف نقش",
  "review.approve": "نشر تقييم",
  "review.reject": "رفض تقييم",
  "review.delete": "حذف تقييم",
  "settings.update": "تحديث إعدادات المتجر",
  "contact_message.update": "تحديث حالة رسالة تواصل",
  "admin.mfa_enable": "تفعيل التحقق بخطوتين",
  "admin.mfa_disable": "تعطيل التحقق بخطوتين",
};

const ENTITY_LABELS: Record<string, string> = {
  order: "طلب",
  product: "منتج",
  product_color: "لون منتج",
  product_variant: "متغير منتج",
  product_image: "صورة منتج",
  studio_pattern: "نقش",
  review: "تقييم",
  store_settings: "إعدادات المتجر",
  contact_message: "رسالة تواصل",
  admin_user: "حساب مدير",
};

const ACTOR_LABELS: Record<string, string> = {
  admin: "مدير",
  mcp: "MCP",
};

function buildAuditHref(page: number): string {
  return page > 1 ? `/admin/audit?page=${page}` : "/admin/audit";
}

function getActionLabel(action: string): string {
  const isMcp = action.startsWith("mcp.");
  const base = isMcp ? action.slice(4) : action;
  const label = ACTION_LABELS[base];
  if (!label) return action;
  return isMcp ? `MCP — ${label}` : label;
}

function AuditRow({ entry }: { entry: AdminAuditEntry }) {
  const actionLabel = getActionLabel(entry.action);
  const entityLabel = ENTITY_LABELS[entry.entity_type] ?? entry.entity_type;
  const actorLabel = ACTOR_LABELS[entry.actor_type] ?? entry.actor_type;
  const isMcp = entry.actor_type === "mcp";

  return (
    <tr className="border-b border-border/70 align-top last:border-b-0">
      <td className="whitespace-nowrap px-4 py-3.5 text-xs font-semibold text-muted-foreground">
        {formatDateTime(entry.created_at)}
      </td>
      <td className="px-4 py-3.5">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-foreground">
              {entry.actor_name}
            </span>
            <span
              className={cn(
                "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold leading-5",
                isMcp
                  ? "border-violet-200 bg-violet-50 text-violet-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800",
              )}
            >
              {actorLabel}
            </span>
          </div>
          {entry.actor_email ? (
            <span
              dir="ltr"
              className="max-w-52 truncate text-start text-xs text-muted-foreground"
              title={entry.actor_email}
            >
              {entry.actor_email}
            </span>
          ) : null}
        </div>
      </td>
      <td className="px-4 py-3.5">
        <p className="text-sm font-bold text-foreground">{actionLabel}</p>
        {actionLabel !== entry.action ? (
          <p
            dir="ltr"
            className="mt-0.5 text-start font-mono text-[11px] text-muted-foreground"
          >
            {entry.action}
          </p>
        ) : null}
      </td>
      <td className="px-4 py-3.5">
        <p className="text-sm font-bold text-foreground">{entityLabel}</p>
        {entry.entity_id ? (
          <p
            dir="ltr"
            className="mt-0.5 max-w-40 truncate text-start font-mono text-[11px] text-muted-foreground"
            title={entry.entity_id}
          >
            {entry.entity_id}
          </p>
        ) : null}
      </td>
      <td className="max-w-md px-4 py-3.5">
        <p className="break-words text-sm leading-6 text-foreground">
          {entry.summary}
        </p>
      </td>
    </tr>
  );
}

async function AuditContent({
  searchParams,
}: Pick<PageProps<"/admin/audit">, "searchParams">) {
  // Guard this page's own data reads; do not rely on the layout alone.
  await requireAdminPage();

  const params = await searchParams;
  const requestedPage = parsePageParam(params.page);

  const {
    entries,
    total,
    page,
    pageSize,
    totalPages,
    generatedAt,
  } = await listAdminAuditEntries(requestedPage);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
            <History className="size-4" aria-hidden="true" />
            سجل النشاط
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            سجل النشاط
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
            سجل قراءة فقط لعمليات الإضافة والتعديل والحذف التي أجراها المديرون
            أو أداة MCP على الطلبات والمنتجات والنقشات والتقييمات والإعدادات.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            آخر تحديث: {formatDateTime(generatedAt)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm font-bold text-muted-foreground shadow-sm">
          إجمالي العمليات:{" "}
          <span className="tabular-nums text-foreground">
            {numberFormatter.format(total)}
          </span>
        </div>
      </header>

      <section aria-labelledby="audit-log-title" className={adminCardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="audit-log-title"
              className="text-base font-extrabold text-foreground"
            >
              العمليات المسجّلة
            </h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              تُعرض الأحدث أولاً. يُسجَّل كل إجراء بعد نجاحه دون التأثير على
              تنفيذه.
            </p>
          </div>
        </div>

        {entries.length === 0 ? (
          <AdminEmptyState
            icon={History}
            title="لا يوجد نشاط مسجّل بعد"
            description="ستظهر هنا عمليات المدير وأداة MCP (مثل تحديث الطلبات، تعديل المنتجات، مراجعة التقييمات، وتحديث الإعدادات) بعد تنفيذها."
            className="mt-4"
          />
        ) : (
          <>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                    <th className="px-4 py-3 text-start font-bold">الوقت</th>
                    <th className="px-4 py-3 text-start font-bold">المنفّذ</th>
                    <th className="px-4 py-3 text-start font-bold">العملية</th>
                    <th className="px-4 py-3 text-start font-bold">الكيان</th>
                    <th className="px-4 py-3 text-start font-bold">الملخص</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <AuditRow key={entry.id} entry={entry} />
                  ))}
                </tbody>
              </table>
            </div>

            <AdminPagination
              page={page}
              totalPages={totalPages}
              total={total}
              pageSize={pageSize || AUDIT_PAGE_SIZE}
              itemLabel="عملية"
              buildHref={buildAuditHref}
              className="mt-4"
            />
          </>
        )}
      </section>

      <p className="rounded-2xl border border-border/70 bg-muted/30 px-4 py-3 text-xs leading-6 text-muted-foreground">
        ملاحظة: سجل النشاط للقراءة فقط ولا يمكن تعديله أو حذفه من لوحة التحكم.
        تُحفظ الملاحظات الداخلية للطلبات في صفحة الطلب ولا تظهر في الملخصات
        العامة.
      </p>
    </div>
  );
}

export default function AdminAuditPage({
  searchParams,
}: PageProps<"/admin/audit">) {
  return (
    <Suspense fallback={<AdminPageSkeleton label="جارٍ تحميل سجل النشاط…" />}>
      <AuditContent searchParams={searchParams} />
    </Suspense>
  );
}
