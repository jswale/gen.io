"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";

type Status = "idle" | "success" | "error";

export function CreateTreeForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    const response = await fetch("/api/v1/trees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });

    if (response.ok) {
      setName("");
      setStatus("success");
      router.refresh();
    } else {
      setStatus("error");
    }
  }

  return (
    <form onSubmit={handleSubmit} data-testid="create-tree-form" className="inline-form">
      <TextField
        label={messages.trees.nameLabel}
        name="name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={messages.trees.namePlaceholder}
        required
      />
      <Button type="submit">{messages.trees.submit}</Button>
      {status === "success" && (
        <p role="status" className="status-msg status-success">
          {messages.trees.created}
        </p>
      )}
      {status === "error" && (
        <p role="alert" className="status-msg status-error">
          {messages.trees.error}
        </p>
      )}
    </form>
  );
}