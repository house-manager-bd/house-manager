import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { openGraphFor, pageAlternates } from "@/lib/seo";
import { AuthCard } from "@/components/auth/auth-card";
import { GoogleButton, OrDivider } from "@/components/auth/google-button";
import { SignupForm } from "@/components/auth/signup-form";

export async function generateMetadata(): Promise<Metadata> {
  const lang = (await getLocale()) as "bn" | "en";
  const [t, tCommon] = await Promise.all([getTranslations("Auth"), getTranslations("Common")]);
  return {
    title: t("signupTitle"),
    alternates: pageAlternates(lang, "/signup"),
    // Indexable, so it gets og:url like the other public pages.
    openGraph: openGraphFor(lang, {
      title: t("signupTitle"),
      description: t("signupSubtitle"),
      path: "/signup",
      siteName: tCommon("appName"),
    }),
  };
}

export default async function SignupPage() {
  const t = await getTranslations("Auth");

  return (
    <AuthCard
      title={t("signupTitle")}
      subtitle={t("signupSubtitle")}
      footer={
        <>
          {t("haveAccount")}{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            {t("loginButton")}
          </Link>
        </>
      }
    >
      {/* Google users answer the mode question on the next screen. */}
      <GoogleButton />
      <OrDivider />
      <SignupForm />
    </AuthCard>
  );
}
