"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { messages, type Messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";

type Locale = "fr" | "en";

type AccountFormProps = {
  initialDisplayName?: string;
  initialEmail?: string;
  initialAvatarUrl?: string | null;
  initialLanguage?: Locale;
  t?: Messages;
};

export function AccountForm({
  initialDisplayName = "",
  initialEmail = "",
  initialAvatarUrl = null,
  initialLanguage = "fr",
  t = messages,
}: AccountFormProps) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [email, setEmail] = useState(initialEmail);
  const [emailPassword, setEmailPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [language, setLanguage] = useState<Locale>(initialLanguage);
  // Chaque message est rattaché à la carte qui l'a déclenché, pour s'afficher
  // sous l'action concernée plutôt qu'en bas de la page.
  const [status, setStatus] = useState<{
    section: Section;
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [activeSection, setActiveSection] = useState<NavId>("profile");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Met en surbrillance l'entrée de navigation de la section visible.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible) setActiveSection(visible.target.id.replace("account-", "") as NavId);
      },
      { rootMargin: "-20% 0px -60% 0px" },
    );
    for (const item of NAV) {
      const el = document.getElementById(`account-${item.id}`);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  async function handleSaveName() {
    setStatus(null);
    const response = await fetch("/api/v1/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName }),
    });
    if (response.ok) {
      setStatus({ section: "name", type: "success", message: t.account.saved });
    } else {
      setStatus({ section: "name", type: "error", message: t.account.error });
    }
  }

  async function handleUpdateEmail() {
    setStatus(null);
    if (!email.trim() || !emailPassword) {
      setStatus({ section: "email", type: "error", message: t.account.error });
      return;
    }
    const response = await fetch("/api/v1/me/email", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, currentPassword: emailPassword }),
    });
    if (response.ok) {
      const body: { email?: string } = await response.json().catch(() => ({}));
      if (body.email) setEmail(body.email);
      setEmailPassword("");
      setStatus({ section: "email", type: "success", message: t.account.emailUpdated });
    } else if (response.status === 409) {
      setStatus({ section: "email", type: "error", message: t.account.emailTaken });
    } else if (response.status === 401) {
      setStatus({ section: "email", type: "error", message: t.account.wrongPassword });
    } else if (response.status === 400) {
      setStatus({ section: "email", type: "error", message: t.account.emailInvalid });
    } else {
      setStatus({ section: "email", type: "error", message: t.account.error });
    }
  }

  async function handleUpdatePassword() {
    setStatus(null);
    if (newPassword.length < 8) {
      setStatus({ section: "password", type: "error", message: t.account.error });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus({ section: "password", type: "error", message: t.account.error });
      return;
    }
    const response = await fetch("/api/v1/password", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (response.ok) {
      setStatus({ section: "password", type: "success", message: t.account.passwordUpdated });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } else {
      setStatus({ section: "password", type: "error", message: t.account.error });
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
      setStatus({ section: "profile", type: "success", message: t.account.avatarSaved });
    } else {
      setStatus({ section: "profile", type: "error", message: t.account.uploadFailed });
    }
  }

  async function handleRemoveAvatar() {
    setStatus(null);
    const response = await fetch("/api/v1/me/avatar", { method: "DELETE" });
    if (response.ok) {
      setAvatarUrl(null);
      router.refresh();
      setStatus({ section: "profile", type: "success", message: t.account.photoRemoved });
    } else {
      setStatus({ section: "profile", type: "error", message: t.account.error });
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
      setStatus({ section: "preferences", type: "success", message: t.account.preferencesSaved });
    } else {
      setStatus({ section: "preferences", type: "error", message: t.account.error });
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
      setStatus({ section: "delete", type: "error", message: t.account.error });
    }
  }

  function statusFor(section: Section) {
    if (status?.section !== section) return null;
    return (
      <p
        role={status.type === "error" ? "alert" : "status"}
        className={`status-msg ${status.type === "success" ? "status-success" : "status-error"}`}
      >
        {status.message}
      </p>
    );
  }

  return (
    <div className="account-layout">
      <nav className="account-nav" aria-label={t.account.navLabel}>
        {NAV.map((item) => (
          <a
            key={item.id}
            href={`#account-${item.id}`}
            className={`account-nav-item${item.id === "danger" ? " is-danger" : ""}${
              activeSection === item.id ? " is-active" : ""
            }`}
            aria-current={activeSection === item.id ? "true" : undefined}
            onClick={(e) => {
              e.preventDefault();
              setActiveSection(item.id);
              document
                .getElementById(`account-${item.id}`)
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            {item.icon}
            {t.account[item.label]}
          </a>
        ))}
      </nav>

      <div className="account-sections">
        <section id="account-profile" className="account-section" aria-labelledby="account-profile-title">
          <h2 id="account-profile-title" className="account-eyebrow">{t.account.navProfile}</h2>
          <Card data-testid="account-form">
            <div className="account-profile-card" data-testid="account-profile">
              <div className="account-avatar-col">
                <button
                  type="button"
                  className="profile-avatar profile-avatar-button"
                  aria-label={t.account.changePhoto}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatarUrl} alt="" />
                  ) : (
                    <span>{getInitials(displayName)}</span>
                  )}
                  <span className="profile-avatar-badge" aria-hidden="true">
                    <CameraIcon />
                  </span>
                </button>
                <p className="account-hint account-hint-center">{t.account.profileHint}</p>
              </div>
              <div className="account-profile-fields">
                <div>
                  <div className="inline-form-inline">
                    <div className="field field-grow">
                      <TextField
                        label={t.account.displayName}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder={t.account.displayNamePlaceholder}
                      />
                    </div>
                    <Button variant="ghost" className="account-inline-btn" onClick={handleSaveName}>
                      {t.account.save}
                    </Button>
                  </div>
                  <p className="account-hint">{t.account.displayNameHint}</p>
                  {statusFor("name")}
                </div>
                <div className="profile-actions">
                  <Button variant="ghost" onClick={() => fileInputRef.current?.click()}>
                    {t.account.upload}
                  </Button>
                  {avatarUrl && (
                    <button type="button" className="account-link-btn" onClick={handleRemoveAvatar}>
                      {t.account.removePhoto}
                    </button>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="visually-hidden"
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleUploadAvatar(file);
                      e.target.value = "";
                    }}
                  />
                </div>
                {statusFor("profile")}
              </div>
            </div>
          </Card>
        </section>

        <section id="account-security" className="account-section" aria-labelledby="account-security-title">
          <h2 id="account-security-title" className="account-eyebrow">{t.account.navSecurity}</h2>
          <Card data-testid="account-email">
            <h3 className="card-title">{t.account.emailSection}</h3>
            <div className="form-stack">
              <TextField
                label={t.account.emailLabel}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                hint={t.account.emailHint}
              />
              <PasswordField
                label={t.account.emailPasswordLabel}
                value={emailPassword}
                onChange={setEmailPassword}
                placeholder={t.account.currentPassword}
                showLabel={t.account.showPassword}
                hideLabel={t.account.hidePassword}
              />
              <Button variant="primary" className="account-submit" onClick={handleUpdateEmail}>
                {t.account.updateEmail}
              </Button>
            </div>
            {statusFor("email")}
          </Card>

          <Card data-testid="account-password">
            <h3 className="card-title">{t.account.passwordSection}</h3>
            <div className="form-stack">
              <PasswordField
                label={t.account.currentPassword}
                value={currentPassword}
                onChange={setCurrentPassword}
                placeholder={t.account.currentPassword}
                showLabel={t.account.showPassword}
                hideLabel={t.account.hidePassword}
              />
              <div className="account-two-cols">
                <PasswordField
                  label={t.account.newPassword}
                  value={newPassword}
                  onChange={setNewPassword}
                  placeholder={t.account.newPasswordPlaceholder}
                  showLabel={t.account.showPassword}
                  hideLabel={t.account.hidePassword}
                />
                <PasswordField
                  label={t.account.confirmPassword}
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  placeholder={t.account.confirmPassword}
                  showLabel={t.account.showPassword}
                  hideLabel={t.account.hidePassword}
                />
              </div>
              <p className="account-hint account-hint-icon">
                <InfoIcon />
                {t.account.passwordHelp}
              </p>
              <Button variant="primary" className="account-submit" onClick={handleUpdatePassword}>
                {t.account.updatePassword}
              </Button>
            </div>
            {statusFor("password")}
          </Card>
        </section>

        <section id="account-preferences" className="account-section" aria-labelledby="account-preferences-title">
          <h2 id="account-preferences-title" className="account-eyebrow">{t.account.navPreferences}</h2>
          <Card data-testid="account-preferences">
            <h3 className="card-title">{t.account.languageSection}</h3>
            <p className="rgpd-body">{t.account.languageHint}</p>
            <div className="pref-grid">
              {(["fr", "en"] as const).map((code) => (
                <label key={code} className="pref-option">
                  <input
                    type="radio"
                    name="language"
                    value={code}
                    checked={language === code}
                    onChange={() => handleChangeLanguage(code)}
                  />
                  <span>{code === "fr" ? t.account.languageFr : t.account.languageEn}</span>
                  <span className="pref-check" aria-hidden="true">
                    <CheckIcon />
                  </span>
                </label>
              ))}
            </div>
            {statusFor("preferences")}
          </Card>
        </section>

        <section id="account-danger" className="account-section" aria-labelledby="account-danger-title">
          <h2 id="account-danger-title" className="account-eyebrow is-danger">{t.account.navDanger}</h2>
          <div data-testid="account-delete" className="danger-zone">
            <div className="danger-zone-main">
              <WarningIcon className="danger-zone-icon" />
              <div>
                <h3 className="danger-zone-title">{t.account.deleteSection}</h3>
                <p className="danger-zone-body">{t.account.deleteBody}</p>
              </div>
            </div>
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              {t.account.delete}
            </Button>
          </div>
          {statusFor("delete")}
        </section>
      </div>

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

type Section = "email" | "name" | "profile" | "preferences" | "password" | "delete";
type NavId = "profile" | "security" | "preferences" | "danger";

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

const iconProps = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function WarningIcon({ className }: { className?: string }) {
  return (
    <svg {...iconProps} width={20} height={20} className={className}>
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg {...iconProps} width={14} height={14} strokeWidth={2.5}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg {...iconProps} width={12} height={12}>
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg {...iconProps} width={12} height={12}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  );
}

function EyeIcon({ off }: { off: boolean }) {
  return (
    <svg {...iconProps}>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
      {off && <line x1="3" y1="3" x2="21" y2="21" />}
    </svg>
  );
}

const NAV: {
  id: NavId;
  label: "navProfile" | "navSecurity" | "navPreferences" | "navDanger";
  icon: ReactNode;
}[] = [
  {
    id: "profile",
    label: "navProfile",
    icon: (
      <svg {...iconProps}>
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    ),
  },
  {
    id: "security",
    label: "navSecurity",
    icon: (
      <svg {...iconProps}>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    ),
  },
  {
    id: "preferences",
    label: "navPreferences",
    icon: (
      <svg {...iconProps}>
        <line x1="4" y1="6" x2="20" y2="6" />
        <line x1="4" y1="12" x2="20" y2="12" />
        <line x1="4" y1="18" x2="20" y2="18" />
      </svg>
    ),
  },
  { id: "danger", label: "navDanger", icon: <WarningIcon /> },
];

function PasswordField({
  label,
  value,
  onChange,
  placeholder,
  showLabel,
  hideLabel,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  showLabel: string;
  hideLabel: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="password-field">
      <TextField
        label={label}
        type={visible ? "text" : "password"}
        // « new-password » empêche le navigateur de préremplir le mot de passe
        // enregistré (y compris pour le mot de passe actuel, à ressaisir).
        autoComplete="new-password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      <button
        type="button"
        className="password-toggle"
        aria-label={visible ? hideLabel : showLabel}
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
      >
        <EyeIcon off={visible} />
      </button>
    </div>
  );
}
