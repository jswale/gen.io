import { AuthForm } from "@/features/auth/AuthForm";

export const dynamic = "force-dynamic";

export default function ConnexionPage() {
  return (
    <main className="auth-page">
      <AuthForm />
    </main>
  );
}