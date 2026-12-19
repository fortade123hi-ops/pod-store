import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/Container";

export default function NotFound() {
  return (
    <Container className="flex flex-col items-center py-24 text-center sm:py-32">
      <p className="text-6xl font-extrabold tracking-tight text-brand">404</p>
      <h1 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">
        الصفحة غير موجودة
      </h1>
      <p className="mt-3 max-w-md leading-8 text-muted-foreground">
        يبدو أن الرابط الذي فتحته غير صحيح أو أن الصفحة قد نُقلت. يمكنك العودة
        إلى الصفحة الرئيسية ومتابعة التسوق.
      </p>
      <Link href="/" className={buttonVariants({ className: "mt-8" })}>
        العودة إلى الرئيسية
      </Link>
    </Container>
  );
}
