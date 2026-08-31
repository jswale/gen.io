"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";

type Status = "idle" | "success" | "error";

export function CreateSourceForm({ treeId }: { treeId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [type, setType] = useState("REGISTRY");
  const [reference, setReference] = useState("");
  const [repository, setRepository] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  const canSubmit = title.trim() !== "";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    const response = await fetch("/api/v1/sources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        treeId,
        title: title.trim(),
        type,
        ...(reference.trim() ? { reference: reference.trim() } : {}),
        ...(repository.trim() ? { repository: repository.trim() } : {}),
      }),
    });

    if (response.ok) {
      setTitle("");
      setReference("");
      setRepository("");
      setStatus("success");
      router.refresh();
    } else {
      setStatus("error");
    }
  }

  return (
    <Card data-testid="create-source-form">
      <h3 className="card-title">{messages.sources.addSourceTitle}</h3>
      <form onSubmit={handleSubmit} className="relation-form">
        <TextField
          label={messages.sources.titleLabel}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={messages.sources.titlePlaceholder}
        />

        <div className="field">
          <label className="field-label" htmlFor="source-type">
            {messages.sources.typeLabel}
          </label>
          <select
            id="source-type"
            className="input"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="REGISTRY">{messages.sources.typeRegistry}</option>
            <option value="DOCUMENT">{messages.sources.typeDocument}</option>
            <option value="BOOK">{messages.sources.typeBook}</option>
            <option value="NEWSPAPER">{messages.sources.typeNewspaper}</option>
            <option value="LETTER">{messages.sources.typeLetter}</option>
            <option value="PHOTO">{messages.sources.typePhoto}</option>
            <option value="WEBSITE">{messages.sources.typeWebsite}</option>
            <option value="ORAL">{messages.sources.typeOral}</option>
            <option value="OTHER">{messages.sources.typeOther}</option>
          </select>
        </div>

        <TextField
          label={messages.sources.referenceLabel}
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          placeholder={messages.sources.referencePlaceholder}
        />

        <TextField
          label={messages.sources.repositoryLabel}
          value={repository}
          onChange={(event) => setRepository(event.target.value)}
          placeholder={messages.sources.repositoryPlaceholder}
        />

        <Button type="submit" disabled={!canSubmit}>
          {messages.sources.addSourceSubmit}
        </Button>

        {status === "success" && (
          <p role="status" className="status-msg status-success">
            {messages.sources.addSourceCreated}
          </p>
        )}
        {status === "error" && (
          <p role="alert" className="status-msg status-error">
            {messages.sources.assertionError}
          </p>
        )}
      </form>
    </Card>
  );
}