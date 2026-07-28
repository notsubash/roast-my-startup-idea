import type { Metadata } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";

import { AppToaster } from "@/components/app-toaster";
import { SkipLink } from "@/components/app-shell";
import { ErrorBoundary } from "@/components/error-boundary";
import { QueryProvider } from "@/components/query-provider";

import "./globals.css";

export const metadata: Metadata = {
  title: "Gavel",
  description:
    "Five AI judges review your startup idea, debate it, and deliver a decision.",
  icons: {
    icon: "/logo-color.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable} h-full`}
      style={
        {
          "--font-ui": "var(--font-geist-sans)",
          "--font-mono": "var(--font-geist-mono)",
        } as React.CSSProperties
      }
    >
      <body className="flex min-h-full flex-col antialiased">
        <SkipLink />
        <QueryProvider>
          <ErrorBoundary>{children}</ErrorBoundary>
        </QueryProvider>
        <AppToaster />
      </body>
    </html>
  );
}
