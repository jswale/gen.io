"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";

type Status = "idle" | "success" | "error";

export function AddMemberForm({ treeId }: { treeId: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("CONTRIBUTOR");
  const [status, setStatus] = useState<Status>("idle");

  const canSubmit = email.trim() !== "";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    const response = await fetch(`/api/v1/trees/${treeId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim(), role }),
    });

    if (response.ok) {
      setEmail("");
      setStatus("success");
      router.refresh();
    } else {
      setStatus("error");
    }
  }

  return (
    <Card data-testid="add-member-form">
      <h3 className="card-title">{messages.members.addTitle}</h3>
      <form onSubmit={handleSubmit} className="relation-form">
        <TextField
          label={messages.members.emailLabel}
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <div className="field">
          <label className="field-label" htmlFor="member-role">
            {messages.members.roleLabel}
          </label>
          <select
            id="member-role"
            className="input"
            value={role}
            onChange={(event) => setRole(event.target.value)}
          >
            <option value="ADMIN">{messages.members.roleAdmin}</option>
            <option value="CONTRIBUTOR">{messages.members.roleContributor}</option>
            <option value="READER">{messages.members.roleReader}</option>
          </select>
        </div>
        <Button type="submit" disabled={!canSubmit}>
          {messages.members.submit}
        </Button>
        {status === "success" && (
          <p role="status" className="status-msg status-success">
            {messages.members.created}
          </p>
        )}
        {status === "error" && (
          <p role="alert" className="status-msg status-error">
            {messages.members.error}
          </p>
        )}
      </form>
    </Card>
  );
}