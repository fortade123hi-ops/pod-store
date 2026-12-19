import Link from "next/link";
import { PackageOpen, WifiOff } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { LoadFailureReason } from "@/lib/catalog/types";
import { cn } from "@/lib/utils";

type CatalogUnavailableProps = {
  reason: LoadFailureReason;
  titleAs?: "h1" | "h2";
  className?: string;
};

/**
 * Friendly state shown when the catalog cannot be loaded: either Supabase is
 * not configured yet (with setup hints in development) or a query failed.
 * Callers place it inside their own page container.
 */
export function CatalogUnavailable({
  reason,
  titleAs: Title = "h2",
  className,
}: CatalogUnavailableProps) {
  const unconfigured = reason === "unconfigured";
  const showSetupHints = unconfigured && process.env.NODE_ENV === "development";
  const codeClass =
    "rounded bg-background px-1.5 py-0.5 font-mono text-[11px] text-foreground";

  return (
    <div className={cn("flex justify-center", className)}>
      <div className="flex w-full max-w-xl flex-col items-center rounded-[2rem] border border-border bg-card p-7 text-center shadow-soft sm:p-10">
        <span className="grid size-16 place-items-center rounded-3xl bg-muted text-muted-foreground">
          {unconfigured ? (
            <PackageOpen className="size-8" aria-hidden="true" />
          ) : (
            <WifiOff className="size-8" aria-hidden="true" />
          )}
        </span>
        <Title className="mt-5 text-xl font-extrabold sm:text-2xl">
          {unconfigured ? "المتجر قيد التجهيز" : "تعذّر تحميل المنتجات"}
        </Title>
        <p className="mt-3 leading-8 text-muted-foreground">
          {unconfigured
            ? "لم نربط المتجر بقاعدة البيانات بعد، لذلك لا تظهر المنتجات حالياً. نعمل على تجهيز التشكيلة وسنعرضها هنا قريباً."
            : "حدث خطأ غير متوقع أثناء جلب المنتجات. حاول تحديث الصفحة بعد قليل، وإن استمرت المشكلة تواصل معنا."}
        </p>

        {showSetupHints && (
          <div className="mt-6 w-full rounded-2xl border border-dashed border-border bg-muted/60 p-4 text-start text-xs leading-6 text-muted-foreground">
            <p className="font-bold text-foreground">
              ملاحظة للمطوّر (تظهر في وضع التطوير فقط):
            </p>
            <ol className="mt-2 list-decimal space-y-1.5 ps-4">
              <li>
                انسخ{" "}
                <code className={codeClass} dir="ltr">
                  .env.example
                </code>{" "}
                إلى{" "}
                <code className={codeClass} dir="ltr">
                  .env.local
                </code>{" "}
                وأضف مفاتيح Supabase.
              </li>
              <li>
                نفّذ ملفات الترحيل{" "}
                <code className={codeClass} dir="ltr">
                  supabase/migrations/0001–0004
                </code>{" "}
                ثم{" "}
                <code className={codeClass} dir="ltr">
                  supabase/seed.sql
                </code>
                .
              </li>
              <li>أعد تشغيل خادم التطوير.</li>
            </ol>
          </div>
        )}

        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Link
            href="/"
            className={buttonVariants({ variant: "outline" })}
          >
            العودة إلى الرئيسية
          </Link>
          <Link href="/studio" className={buttonVariants({ variant: "ghost" })}>
            استوديو التصميم
          </Link>
        </div>
      </div>
    </div>
  );
}
