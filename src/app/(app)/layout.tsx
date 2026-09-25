import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/security/password";
import { SESSION_COOKIE } from "@/lib/security/auth";
import pkg from "../../../package.json";
import { NavBar } from "@/features/shell/NavBar";
import { Footer } from "@/features/shell/Footer";
import { LocaleProvider } from "@/i18n/locale-context";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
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

  const locale = session.user.language === "en" ? "en" : "fr";

  return (
    <LocaleProvider locale={locale}>
      <div className="app-shell">
        <NavBar user={session.user} locale={locale} version={pkg.version} />
        <main className="app-main">{children}</main>
        <Footer locale={locale} />
      </div>
    </LocaleProvider>
  );
}