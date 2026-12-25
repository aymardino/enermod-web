import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NewPasswordForm } from "@/components/admin/auth-forms";
import { privateMetadata } from "@/lib/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "auth" });
  return privateMetadata(t("newPasswordTitle"));
}

/** Choose a new password: reached from the "forgot password" e-mail (the one-time link signs
 *  the person in first) and from the account page. Signed-in visitors only. */
export default async function AccountPasswordPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const { reset } = await searchParams;
  return <NewPasswordForm reset={reset === "1"} />;
}
