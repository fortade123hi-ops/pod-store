import { notFound } from "next/navigation";

/**
 * Catch-all for unknown `/admin/*` URLs. Next only uses the root
 * `app/not-found.tsx` for unmatched routes, so without this page a mistyped
 * admin URL would render the storefront 404. Calling `notFound()` here keeps
 * the 404 inside the protected admin shell (`not-found.tsx` in this segment).
 */
export default function AdminUnknownRoutePage() {
  notFound();
}
