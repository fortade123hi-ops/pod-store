import type { Metadata } from "next";
import { Suspense } from "react";
import { Palette, Trash2 } from "lucide-react";
import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminPageSkeleton } from "@/components/admin/AdminSkeletons";
import { InlineActionForm } from "@/components/admin/InlineActionForm";
import { StudioPatternEditForm } from "@/components/admin/StudioPatternEditForm";
import { StudioPatternUploadForm } from "@/components/admin/StudioPatternUploadForm";
import { requireAdminPage } from "@/lib/admin/auth";
import { deleteStudioPatternAction } from "@/lib/admin/pattern-actions";
import { listAdminStudioPatterns } from "@/lib/admin/pattern-queries";
import { adminCardClass } from "@/lib/admin/styles";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "نقشات الاستوديو",
  description:
    "إدارة النقشات والتصاميم الجاهزة التي تظهر للعملاء في استوديو التصميم.",
};

async function PatternsContent() {
  await requireAdminPage();

  const patterns = await listAdminStudioPatterns();
  const activeCount = patterns.filter((pattern) => pattern.is_active).length;
  const nextSortOrder = patterns.reduce(
    (max, pattern) => Math.max(max, pattern.sort_order + 1),
    0,
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
            <Palette className="size-4" aria-hidden="true" />
            إدارة استوديو التصميم
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            نقشات الاستوديو الجاهزة
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
            أضف تصاميم ونقشات جاهزة بصيغة PNG أو JPG لتظهر للعملاء في استوديو
            التصميم بجانب «رفع صورة» و«إضافة نص»، حيث يمكنهم إدراجها كصورة على
            القطعة وتحريكها وتغيير حجمها قبل الطلب.
          </p>
        </div>
        <p className="rounded-full border border-border bg-card px-4 py-2 text-xs font-bold text-muted-foreground">
          إجمالي النقشات:{" "}
          <span className="tabular-nums text-foreground">{patterns.length}</span>
          {" · "}
          الظاهرة في الاستوديو:{" "}
          <span className="tabular-nums text-foreground">{activeCount}</span>
        </p>
      </header>

      <section aria-label="إضافة نقش جديد" className={adminCardClass}>
        <div className="mb-4 flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
            <Palette className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-foreground">
              إضافة نقش جديد
            </h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              ارفع صورة النقش وسمِّه وحدد ترتيب ظهوره. عند تفعيله سيظهر مباشرة
              في لوحة «النقشات الجاهزة» داخل الاستوديو.
            </p>
          </div>
        </div>
        <StudioPatternUploadForm nextSortOrder={nextSortOrder} />
      </section>

      <section aria-label="النقشات المضافة" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-foreground">
            النقشات المضافة
          </h2>
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-muted-foreground">
            {patterns.length}
          </span>
        </div>

        {patterns.length === 0 ? (
          <AdminEmptyState
            icon={Palette}
            title="لا توجد نقشات جاهزة بعد"
            description="ارفع أول نقش من النموذج أعلاه ليظهر للعملاء في استوديو التصميم. يمكنك إخفاء أي نقش مؤقتاً دون حذفه."
            className="bg-card"
          />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {patterns.map((pattern) => (
              <li
                key={pattern.id}
                className="flex flex-col rounded-2xl border border-border bg-card p-4 shadow-sm"
              >
                <div className="relative overflow-hidden rounded-xl border border-border bg-muted/40">
                  {pattern.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={pattern.url}
                      alt={pattern.name}
                      loading="lazy"
                      className="aspect-square w-full object-contain p-3"
                    />
                  ) : (
                    <div className="grid aspect-square w-full place-items-center px-4 text-center text-xs text-muted-foreground">
                      تعذّر عرض صورة النقش
                    </div>
                  )}
                  <span
                    className={cn(
                      "absolute top-2 start-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold leading-none",
                      pattern.is_active
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-border bg-background text-muted-foreground",
                    )}
                  >
                    <span
                      className="size-1.5 rounded-full bg-current"
                      aria-hidden="true"
                    />
                    {pattern.is_active ? "ظاهر في الاستوديو" : "مخفي"}
                  </span>
                </div>

                <div className="mt-3 flex-1">
                  <StudioPatternEditForm pattern={pattern} />
                </div>

                <div className="mt-3 border-t border-border pt-3">
                  <InlineActionForm
                    action={deleteStudioPatternAction}
                    fields={{ pattern_id: pattern.id }}
                    label="حذف النقش"
                    pendingLabel="جارٍ الحذف…"
                    variant="ghost"
                    confirmMessage={`هل تريد حذف النقش «${pattern.name}» نهائياً؟ سيختفي من الاستوديو فوراً.`}
                    icon={
                      <Trash2 className="size-4 text-danger" aria-hidden="true" />
                    }
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function AdminPatternsPage() {
  return (
    <Suspense
      fallback={<AdminPageSkeleton label="جارٍ تحميل نقشات الاستوديو…" />}
    >
      <PatternsContent />
    </Suspense>
  );
}
