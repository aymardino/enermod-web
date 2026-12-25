import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Magic } from "./view";
import { privateMetadata } from "@/lib/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "auth" });
  return privateMetadata(t("signInTitle"));
}

export default function MagicPage() {
  return <Suspense fallback={null}><Magic /></Suspense>;
}
