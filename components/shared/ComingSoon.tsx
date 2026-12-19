import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/Container";

type ComingSoonProps = {
  title: string;
  description: string;
  icon: LucideIcon;
};

/** Temporary placeholder for routes delivered in later milestones. */
export function ComingSoon({ title, description, icon: Icon }: ComingSoonProps) {
  return (
    <Container className="flex flex-col items-center py-20 text-center sm:py-28">
      <span className="grid size-16 place-items-center rounded-3xl bg-brand-soft text-brand">
        <Icon className="size-8" aria-hidden="true" />
      </span>
      <p className="mt-6 inline-flex rounded-full border border-border bg-muted px-3 py-1 text-xs font-bold text-muted-foreground">
        قيد الإنشاء
      </p>
      <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
        {title}
      </h1>
      <p className="mt-4 max-w-xl leading-8 text-muted-foreground">
        {description}
      </p>
      <Link
        href="/"
        className={buttonVariants({ variant: "outline", className: "mt-8" })}
      >
        العودة إلى الرئيسية
      </Link>
    </Container>
  );
}
