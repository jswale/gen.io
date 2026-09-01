"use client";

import { useState } from "react";
import { messages } from "@/i18n/messages";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";

export function RgpdPanel() {
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);

  async function handleExport() {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/api/v1/rgpd/portability";
  }

  async function handleDelete() {
    const response = await fetch("/api/v1/rgpd", { method: "DELETE" });
    if (response.ok) {
      setDone(true);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/connexion";
    } else {
      setError(true);
    }
  }

  if (done) return null;

  return (
    <>
      <Card data-testid="rgpd-panel">
        <h3 className="card-title">{messages.rgpd.portabilityTitle}</h3>
        <p className="rgpd-body">{messages.rgpd.portabilityBody}</p>
        <Button variant="ghost" onClick={handleExport}>
          {messages.rgpd.download}
        </Button>
      </Card>

      <Card data-testid="rgpd-delete">
        <h3 className="card-title">{messages.rgpd.deletionTitle}</h3>
        <p className="rgpd-body">{messages.rgpd.deletionBody}</p>
        {!confirming ? (
          <Button variant="ghost" onClick={() => setConfirming(true)}>
            {messages.rgpd.delete}
          </Button>
        ) : (
          <div className="media-upload">
            <Button onClick={handleDelete}>{messages.rgpd.confirm}</Button>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              {messages.rgpd.cancel}
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="status-msg status-error">
            {messages.rgpd.error}
          </p>
        )}
      </Card>
    </>
  );
}