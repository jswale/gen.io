"use client";

import { useState } from "react";
import { messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";

type Mode = "login" | "register";

export function AuthForm() {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const response = await fetch("/api/v1/auth", {
      method: mode === "login" ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        remember,
        ...(mode === "register" && displayName.trim()
          ? { displayName: displayName.trim() }
          : {}),
      }),
    });

    if (response.ok) {
      // Redirection complète : le layout serveur (protégé) relit le cookie
      // de session, sinon le RSC préfetché garderait l'état non connecté.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/trees";
    } else {
      const body = (await response.json().catch(() => null)) as
        | { error?: string }
        | null;
      setError(body?.error ?? messages.auth.error);
    }
  }

  return (
    <Card className="auth-card">
      <h1 className="page-title">
        {mode === "login" ? messages.auth.loginTitle : messages.auth.registerTitle}
      </h1>
      <form onSubmit={handleSubmit} className="auth-form" data-testid="auth-form">
        {mode === "register" && (
          <TextField
            label={messages.auth.displayNameLabel}
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
        )}
        <TextField
          label={messages.auth.emailLabel}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <TextField
          label={messages.auth.passwordLabel}
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        {mode === "login" && (
          <label className="remember-row">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="input-check"
            />
            {messages.auth.remember}
          </label>
        )}
        {error && (
          <p role="alert" className="status-msg status-error">
            {error}
          </p>
        )}
        <Button type="submit">
          {mode === "login" ? messages.auth.loginSubmit : messages.auth.registerSubmit}
        </Button>
      </form>
      <button
        type="button"
        className="auth-switch"
        onClick={() => {
          setMode(mode === "login" ? "register" : "login");
          setError("");
        }}
      >
        {mode === "login"
          ? messages.auth.switchToRegister
          : messages.auth.switchToLogin}
      </button>
    </Card>
  );
}