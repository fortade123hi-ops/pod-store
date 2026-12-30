"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/observability/client";
import "./globals.css";

/**
 * Last-resort boundary for errors thrown in the root layout. It renders its
 * own document (html/body) and loads the global stylesheet itself; this file
 * must be a Client Component and cannot export `metadata`.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[global-error]", error);
    reportClientError(error, "global");
  }, [error]);

  return (
    <html lang="ar" dir="rtl">
      <head>
        <title>حدث خطأ غير متوقع | ستايلك</title>
      </head>
      <body
        style={{
          minHeight: "100vh",
          margin: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#f4f4f5",
          color: "#0a0a0a",
          fontFamily:
            "var(--font-cairo), ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
          padding: "24px",
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: "460px",
            borderRadius: "24px",
            border: "1px solid #e4e4e7",
            backgroundColor: "#ffffff",
            padding: "36px 24px",
            textAlign: "center",
            boxShadow: "0 8px 30px rgba(0, 0, 0, 0.06)",
          }}
        >
          <p
            aria-hidden="true"
            style={{
              width: "56px",
              height: "56px",
              margin: "0 auto 16px",
              borderRadius: "16px",
              backgroundColor: "#fef2f2",
              color: "#dc2626",
              display: "grid",
              placeItems: "center",
              fontSize: "28px",
              fontWeight: 800,
            }}
          >
            !
          </p>
          <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 800 }}>
            حدث خطأ غير متوقع
          </h1>
          <p
            style={{
              margin: "12px 0 0",
              fontSize: "14px",
              lineHeight: 1.9,
              color: "#52525b",
            }}
          >
            تعذّر عرض الصفحة بسبب خطأ غير متوقع في المتجر. حاول إعادة المحاولة،
            وإذا استمرت المشكلة يمكنك العودة إلى الصفحة الرئيسية.
          </p>
          <div
            style={{
              marginTop: "24px",
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "12px",
            }}
          >
            <button
              type="button"
              onClick={() => retry()}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                height: "44px",
                padding: "0 20px",
                borderRadius: "12px",
                border: "1px solid #047857",
                backgroundColor: "#047857",
                color: "#ffffff",
                fontSize: "14px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              إعادة المحاولة
            </button>
            {/* Plain anchor: global-error can render without the app router. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                height: "44px",
                padding: "0 20px",
                borderRadius: "12px",
                border: "1px solid #e4e4e7",
                backgroundColor: "#ffffff",
                color: "#0a0a0a",
                fontSize: "14px",
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              العودة إلى الرئيسية
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
