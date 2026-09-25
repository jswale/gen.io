import { cookies } from "next/headers";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";
import { prisma } from "@/lib/db/prisma";
import { getMessages, type Locale } from "@/i18n/messages";
import { redirect } from "next/navigation";
import { AccountForm } from "@/features/account/AccountForm";

export default async function ComptePage() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) redirect("/login");

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date() || session.user.status !== "ACTIVE") {
    redirect("/login");
  }

  const user = session.user;
  const locale: Locale = user.language === "en" ? "en" : "fr";
  const t = getMessages(locale);

  return (
    <section className="account-page">
      <header className="page-header">
        <h1 className="page-title">{t.account.title}</h1>
        <p className="page-subtitle">{t.account.subtitle}</p>
      </header>
      <AccountForm
        initialEmail={user.email}
        initialDisplayName={user.displayName ?? ""}
        initialAvatarUrl={user.avatarUrl ?? null}
        initialLanguage={user.language === "en" ? "en" : "fr"}
        t={t}
      />
    </section>
  );
}