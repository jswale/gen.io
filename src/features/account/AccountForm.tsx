"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { messages, type Messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";

type Locale = "fr" | "en";

type AccountFormProps = {
  initialDisplayName?: string;
  initialAvatarUrl?: string | null;
  initialLanguage?: Locale;
  t?: Messages;
};

export function AccountForm({
  initialDisplayName = "",
  initialAvatarUrl = null,
  initialLanguage = "fr",
  t = messages,
}: AccountFormProps) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [language, setLanguage] = useState<Locale>(initialLanguage);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleSaveName() {
    setStatus(null);
    const response = await fetch("/api/v1/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName }),
    });
    if (response.ok) {
      setStatus({ type: "success", message: t.account.saved });
    } else {
      setStatus({ type: "error", message: t.account.error });
    }
  }

  async function handleUpdatePassword() {
    setStatus(null);
    if (newPassword.length < 8) {
      setStatus({ type: "error", message: t.account.error });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus({ type: "error", message: t.account.error });
      return;
    }
    const response = await fetch("/api/v1/password", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (response.ok) {
      setStatus({ type: "success", message: t.account.passwordUpdated });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } else {
      setStatus({ type: "error", message: t.account.error });
    }
  }

  async function handleUploadAvatar(file: File) {
    setStatus(null);
    const formData = new FormData();
    formData.append("file", file);
    const response = await fetch("/api/v1/me/avatar", {
      method: "POST",
      body: formData,
    });
    if (response.ok) {
      const body: { avatarUrl: string } = await response.json();
      setAvatarUrl(body.avatarUrl);
      router.refresh();
      setStatus({ type: "success", message: t.account.avatarSaved });
    } else {
      setStatus({ type: "error", message: t.account.uploadFailed });
    }
  }

  async function handleRemoveAvatar() {
    setStatus(null);
    const response = await fetch("/api/v1/me/avatar", { method: "DELETE" });
    if (response.ok) {
      setAvatarUrl(null);
      router.refresh();
      setStatus({ type: "success", message: t.account.photoRemoved });
    } else {
      setStatus({ type: "error", message: t.account.error });
    }
  }

  async function handleChangeLanguage(next: Locale) {
    setStatus(null);
    setLanguage(next);
    const response = await fetch("/api/v1/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: next }),
    });
    if (response.ok) {
      router.refresh();
      setStatus({ type: "success", message: t.account.preferencesSaved });
    } else {
      setStatus({ type: "error", message: t.account.error });
    }
  }

  function closeDeleteConfirm() {
    if (!deleting) setConfirmDelete(false);
  }

  async function handleDelete() {
    if (!confirmDelete) return;
    setDeleting(true);
    const response = await fetch("/api/v1/rgpd", { method: "DELETE" });
    if (response.ok) {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/login";
    } else {
      setDeleting(false);
      setConfirmDelete(false);
      setStatus({ type: "error", message: t.account.error });
    }
  }

  return (
    <div className="identity-card account-stack">
      <Card data-testid="account-form">
        <h2 className="card-title">{t.account.displayName}</h2>
        <div className="inline-form-inline">
          <div className="field field-grow">
            <TextField
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t.account.displayNamePlaceholder}
            />
          </div>
          <Button variant="ghost" onClick={handleSaveName}>
            {t.account.save}
          </Button>
        </div>
      </Card>

      <Card data-testid="account-profile">
        <h2 className="card-title">{t.account.profileSection}</h2>
        <p className="rgpd-body">{t.account.profileHint}</p>
        <div className="profile-preview-row">
          <div className="profile-avatar" aria-hidden="true">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" />
            ) : (
              <span>{getInitials(displayName)}</span>
            )}
          </div>
          <div className="profile-actions">
            <Button variant="ghost" onClick={() => fileInputRef.current?.click()}>
              {t.account.upload}
            </Button>
            {avatarUrl && (
              <Button variant="danger-soft" onClick={handleRemoveAvatar}>
                {t.account.removePhoto}
              </Button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="visually-hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadAvatar(file);
                e.target.value = "";
              }}
            />
          </div>
        </div>
      </Card>

      <Card data-testid="account-preferences">
        <h2 className="card-title">{t.account.languageSection}</h2>
        <p className="rgpd-body">{t.account.languageHint}</p>
        <div className="pref-grid">
          <label className="pref-option">
            <input
              type="radio"
              name="language"
              value="fr"
              checked={language === "fr"}
              onChange={() => handleChangeLanguage("fr")}
            />
            <span>{t.account.languageFr}</span>
          </label>
          <label className="pref-option">
            <input
              type="radio"
              name="language"
              value="en"
              checked={language === "en"}
              onChange={() => handleChangeLanguage("en")}
            />
            <span>{t.account.languageEn}</span>
          </label>
        </div>
      </Card>

      <Card data-testid="account-password">
        <h2 className="card-title">{t.account.passwordSection}</h2>
        <div className="form-stack">
          <TextField
            label={t.account.currentPassword}
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder={t.account.currentPassword}
          />
          <TextField
            label={t.account.newPassword}
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder={t.account.newPasswordPlaceholder}
          />
          <TextField
            label={t.account.confirmPassword}
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder={t.account.confirmPassword}
          />
          <Button variant="ghost" onClick={handleUpdatePassword}>
            {t.account.updatePassword}
          </Button>
        </div>
      </Card>

      <Card data-testid="account-delete" className="delete-card">
        <h2 className="card-title delete-title">{t.account.deleteSection}</h2>
        <p className="rgpd-body delete-body">{t.account.deleteBody}</p>
        <Button variant="danger" onClick={() => setConfirmDelete(true)}>
          {t.account.delete}
        </Button>
        {status && (
          <p role="alert" className={`status-msg ${status.type === "success" ? "status-success" : "status-error"}`}>
            {status.message}
          </p>
        )}
      </Card>

      {confirmDelete && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeDeleteConfirm();
          }}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            aria-describedby="delete-account-body"
          >
            <h3 id="delete-account-title" className="modal-title">
              {t.account.deleteConfirmTitle}
            </h3>
            <p id="delete-account-body" className="modal-body">
              {t.account.deleteConfirmBody}
            </p>
            <div className="modal-actions">
              <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                {t.account.cancel}
              </Button>
              <Button variant="danger" onClick={handleDelete} disabled={deleting}>
                {t.account.confirmDelete}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase()
    .slice(0, 2);
}