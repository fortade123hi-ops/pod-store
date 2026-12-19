import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, PackagePlus } from "lucide-react";
import { AdminPageSkeleton } from "@/components/admin/AdminSkeletons";
import {
  ProductForm,
  type ProductFormInitial,
} from "@/components/admin/ProductForm";
import { requireAdminPage } from "@/lib/admin/auth";
import { listAdminCategories } from "@/lib/admin/queries";
import { adminCardClass } from "@/lib/admin/styles";

export const metadata: Metadata = {
  title: "إضافة منتج جديد",
  description: "إنشاء منتج جاهز أو قابل للتصميم في كتالوج متجر ستايلك.",
};

const INITIAL_PRODUCT_FORM: ProductFormInitial = {
  title: "",
  slug: "",
  kind: "ready_made",
  garment_type: "tshirt",
  category_id: "",
  description: "",
  base_price: "",
  compare_at_price: "",
  print_file_path: "",
  tags: "",
  is_featured: false,
  is_active: true,
};

async function NewProductContent() {
  await requireAdminPage();
  const categories = await listAdminCategories();

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <Link
          href="/admin/products"
          className="inline-flex items-center gap-1.5 rounded-full text-sm font-bold text-muted-foreground transition-colors hover:text-brand"
        >
          <ArrowRight className="size-4" aria-hidden="true" />
          العودة إلى المنتجات
        </Link>
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
            <PackagePlus className="size-4" aria-hidden="true" />
            إضافة منتج
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            منتج جديد
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
            أدخل البيانات الأساسية للمنتج. بعد الحفظ ستنتقل إلى صفحة المنتج
            لإضافة الألوان والمقاسات والمخزون والصور.
          </p>
        </div>
      </header>

      <section
        aria-labelledby="new-product-title"
        className={adminCardClass}
      >
        <h2
          id="new-product-title"
          className="mb-5 text-base font-extrabold text-foreground"
        >
          بيانات المنتج الأساسية
        </h2>
        <ProductForm
          mode="create"
          initial={INITIAL_PRODUCT_FORM}
          categories={categories}
        />
      </section>
    </div>
  );
}

export default function AdminNewProductPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton label="جارٍ تحميل نموذج المنتج…" />}>
      <NewProductContent />
    </Suspense>
  );
}
