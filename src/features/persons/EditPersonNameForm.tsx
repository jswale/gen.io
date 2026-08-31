"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";
import type { Name } from "@/lib/domain/names/name";

type Status = "idle" | "success" | "error";

export function EditPersonNameForm({
  personId,
  name,
}: {
  personId: string;
  name: Name;
}) {
  const router = useRouter();
  const [givenNames, setGivenNames] = useState(name.givenNames.join(" "));
  const [surname, setSurname] = useState(name.surnameParts.join(" "));
  const [status, setStatus] = useState<Status>("idle");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedGiven = givenNames.trim();
    const trimmedSurname = surname.trim();
    if (!trimmedGiven && !trimmedSurname) return;

    const response = await fetch(`/api/v1/persons/${personId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: {
          givenNames: trimmedGiven.split(/\s+/).filter(Boolean),
          surnameParts: trimmedSurname ? [trimmedSurname] : [],
          prefix: name.prefix,
          suffix: name.suffix,
          originalForm: name.originalForm,
        },
      }),
    });

    if (response.ok) {
      setStatus("success");
      router.refresh();
    } else {
      setStatus("error");
    }
  }

  return (
    <Card data-testid="edit-person-name-form">
      <h3 className="card-title">{messages.persons.editTitle}</h3>
      <form onSubmit={handleSubmit} className="inline-form">
        <TextField
          label={messages.persons.givenNamesLabel}
          value={givenNames}
          onChange={(event) => setGivenNames(event.target.value)}
        />
        <TextField
          label={messages.persons.surnameLabel}
          value={surname}
          onChange={(event) => setSurname(event.target.value)}
        />
        <Button type="submit">{messages.persons.editSubmit}</Button>
        {status === "success" && (
          <p role="status" className="status-msg status-success">
            {messages.persons.edited}
          </p>
        )}
        {status === "error" && (
          <p role="alert" className="status-msg status-error">
            {messages.persons.error}
          </p>
        )}
      </form>
    </Card>
  );
}