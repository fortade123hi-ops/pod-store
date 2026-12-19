import Link from "next/link";
import { SearchX } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { adminCardClass } from "@/lib/admin/styles";

export default function AdminNotFound() {
  return (
    <div className="grid min-h-[50vh] place-items-center py-10">
      <div className={`${adminCardClass} w-full max-w-md text-center`}>
        <span
          aria-hidden="true"
          className="mx-auto grid size-14 place-items-center rounded-2xl bg-muted text-muted-foreground"
        >
          <SearchX className="size-7" />
        </span>
        <p className="mt-4 text-4xl font-extrabold tracking-tight text-brand">
          404
        </p>
        <h1 className="mt-2 text-xl font-extrabold text-foreground">
          العنصر المطلوب غير موجود
        </h1>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          ربما تم حذف الطلب أو المنتج الذي تحاول الوصول إليه، أو أن الرابط غير
          صحيح.
        </p>
        <Link
          href="/admin"
          className={buttonVariants({ className: "mt-6" })}
        >
          العودة إلى لوحة التحكم
        </Link>
      </div>
    </div>
  );
}
