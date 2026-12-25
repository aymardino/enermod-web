import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthForm } from "@/components/admin/auth-forms";
import { PROVIDERS } from "@/lib/auth-providers";
import { WithData } from "@/lib/server-data";
import { privateMetadata } from "@/lib/metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await params).locale, namespace: "auth" });
  return privateMetadata(t("signUpTitle"));
}

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <WithData queries={[PROVIDERS]}>
      <AuthForm mode="sign-up" next={next} />
    </WithData>
  );
}
