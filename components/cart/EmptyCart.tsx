import Link from "next/link";
import { ArrowLeft, Palette, ShoppingBag } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type EmptyCartProps = {
  title?: string;
  description?: string;
  className?: string;
};

/** Empty cart state with calls to action back to the shop and the studio. */
export function EmptyCart({
  title = "سلتك فارغة حالياً",
  description = "لم تُضف أي قطعة إلى السلة بعد. تصفّح التشكيلة الجاهزة، أو صمّم قطعتك الخاصة في الاستوديو.",
  className,
}: EmptyCartProps) {
  return (
    <div className={cn("flex justify-center", className)}>
      <div className="flex w-full max-w-xl flex-col items-center rounded-[2rem] border border-border bg-card p-7 text-center shadow-soft sm:p-10">
        <span className="grid size-16 place-items-center rounded-3xl bg-brand-soft text-brand">
          <ShoppingBag className="size-8" aria-hidden="true" />
        </span>
        <h2 className="mt-5 text-xl font-extrabold sm:text-2xl">{title}</h2>
        <p className="mt-3 max-w-md leading-8 text-muted-foreground">
          {description}
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Link href="/shop" className={buttonVariants({ size: "lg" })}>
            تصفّح المتجر
            <ArrowLeft className="size-5" aria-hidden="true" />
          </Link>
          <Link
            href="/studio"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            <Palette className="size-5" aria-hidden="true" />
            استوديو التصميم
          </Link>
        </div>
      </div>
    </div>
  );
}
