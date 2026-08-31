"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";

type Status = "idle" | "success" | "error";

export function CreatePersonForm({ treeId }: { treeId: string }) {
  const router = useRouter();
  const [givenNames, setGivenNames] = useState("");
  const [surname, setSurname] = useState("");
  const [prefix, setPrefix] = useState("");
  const [suffix, setSuffix] = useState("");
  const [original, setOriginal] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedGiven = givenNames.trim();
    const trimmedSurname = surname.trim();
    if (!trimmedGiven && !trimmedSurname) return;

    const response = await fetch("/api/v1/persons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        treeId,
        name: {
          givenNames: trimmedGiven
            .split(/\s+/)
            .filter(Boolean),
          surnameParts: trimmedSurname ? [trimmedSurname] : [],
          prefix: prefix.trim() || undefined,
          suffix: suffix.trim() || undefined,
          originalForm: original.trim() || undefined,
        },
      }),
    });

    if (response.ok) {
      setGivenNames("");
      setSurname("");
      setPrefix("");
      setSuffix("");
      setOriginal("");
      setStatus("success");
      router.refresh();
    } else {
      setStatus("error");
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="create-person-form"
      className="inline-form"
    >
      <TextField
        label={messages.persons.givenNamesLabel}
        value={givenNames}
        onChange={(event) => setGivenNames(event.target.value)}
        placeholder={messages.persons.givenNamesPlaceholder}
      />
      <TextField
        label={messages.persons.surnameLabel}
        value={surname}
        onChange={(event) => setSurname(event.target.value)}
        placeholder={messages.persons.surnamePlaceholder}
      />
      <TextField
        label={messages.persons.prefixLabel}
        value={prefix}
        onChange={(event) => setPrefix(event.target.value)}
        placeholder={messages.persons.prefixPlaceholder}
      />
      <TextField
        label={messages.persons.suffixLabel}
        value={suffix}
        onChange={(event) => setSuffix(event.target.value)}
        placeholder={messages.persons.suffixPlaceholder}
      />
      <TextField
        label={messages.persons.originalLabel}
        value={original}
        onChange={(event) => setOriginal(event.target.value)}
        placeholder={messages.persons.originalPlaceholder}
      />
      <Button type="submit">{messages.persons.submit}</Button>
      {status === "success" && (
        <p role="status" className="status-msg status-success">
          {messages.persons.created}
        </p>
      )}
      {status === "error" && (
        <p role="alert" className="status-msg status-error">
          {messages.persons.error}
        </p>
      )}
    </form>
  );
}