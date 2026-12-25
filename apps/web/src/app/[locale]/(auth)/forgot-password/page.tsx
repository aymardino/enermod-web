import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ForgotPasswordForm } from "@/components/admin/auth-forms";
import { PROVIDERS } from "@/lib/auth-providers";
import { WithData } from "@/lib/server-data";
import { privateMetadata } from "@/lib/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "auth" });
  return privateMetadata(t("forgotTitle"));
}

export default function ForgotPasswordPage() {
  return (
    <WithData queries={[PROVIDERS]}>
      <ForgotPasswordForm />
    </WithData>
  );
}
