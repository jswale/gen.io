"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";

type Status = "idle" | "success" | "error";

export type SourceOption = {
  id: string;
  title: string;
};

export type CitationOption = {
  id: string;
  location: string;
};

export function CreateAssertionForm({
  treeId,
  personId,
  sources,
  citations,
}: {
  treeId: string;
  personId: string;
  sources: SourceOption[];
  citations: CitationOption[];
}) {
  const router = useRouter();
  const [predicate, setPredicate] = useState("BIRTH_DATE");
  const [value, setValue] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [citationId, setCitationId] = useState("");
  const [confidence, setConfidence] = useState("MEDIUM");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  const canSubmit = value.trim() !== "" && sourceId !== "";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    const response = await fetch("/api/v1/assertions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        treeId,
        subjectId: personId,
        predicate,
        value: value.trim(),
        sourceId,
        ...(citationId ? { citationId } : {}),
        confidence,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      }),
    });

    if (response.ok) {
      setValue("");
      setSourceId("");
      setCitationId("");
      setNotes("");
      setStatus("success");
      router.refresh();
    } else {
      setStatus("error");
    }
  }

  return (
    <Card data-testid="create-assertion-form">
      <h3 className="card-title">{messages.sources.assertionTitle}</h3>
      <form onSubmit={handleSubmit} className="relation-form">
        <div className="field">
          <label className="field-label" htmlFor="assertion-predicate">
            {messages.sources.predicateLabel}
          </label>
          <select
            id="assertion-predicate"
            className="input"
            value={predicate}
            onChange={(event) => setPredicate(event.target.value)}
          >
            <option value="BIRTH_DATE">{messages.sources.predicateBirthDate}</option>
            <option value="BIRTH_PLACE">{messages.sources.predicateBirthPlace}</option>
            <option value="DEATH_DATE">{messages.sources.predicateDeathDate}</option>
            <option value="DEATH_PLACE">{messages.sources.predicateDeathPlace}</option>
            <option value="MARRIAGE_DATE">{messages.sources.predicateMarriageDate}</option>
            <option value="OCCUPATION">{messages.sources.predicateOccupation}</option>
            <option value="RESIDENCE">{messages.sources.predicateResidence}</option>
            <option value="NAME">{messages.sources.predicateName}</option>
            <option value="OTHER">{messages.sources.predicateOther}</option>
          </select>
        </div>

        <TextField
          label={messages.sources.valueLabel}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={messages.sources.valuePlaceholder}
        />

        <div className="field">
          <label className="field-label" htmlFor="assertion-source">
            {messages.sources.sourceSelectLabel}
          </label>
          <select
            id="assertion-source"
            className="input"
            value={sourceId}
            onChange={(event) => {
              setSourceId(event.target.value);
              setCitationId("");
            }}
          >
            <option value="">{messages.sources.sourceSelectNone}</option>
            {sources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.title}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="assertion-citation">
            {messages.sources.citationSelectLabel}
          </label>
          <select
            id="assertion-citation"
            className="input"
            value={citationId}
            onChange={(event) => setCitationId(event.target.value)}
          >
            <option value="">{messages.sources.citationSelectNone}</option>
            {citations.map((citation) => (
              <option key={citation.id} value={citation.id}>
                {citation.location}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="assertion-confidence">
            {messages.sources.confidenceLabel}
          </label>
          <select
            id="assertion-confidence"
            className="input"
            value={confidence}
            onChange={(event) => setConfidence(event.target.value)}
          >
            <option value="HIGH">{messages.sources.confidenceHigh}</option>
            <option value="MEDIUM">{messages.sources.confidenceMedium}</option>
            <option value="LOW">{messages.sources.confidenceLow}</option>
            <option value="UNKNOWN">{messages.sources.confidenceUnknown}</option>
          </select>
        </div>

        <TextField
          label={messages.sources.notesLabel}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder={messages.sources.notesPlaceholder}
        />

        <Button type="submit" disabled={!canSubmit}>
          {messages.sources.addAssertionSubmit}
        </Button>

        {status === "success" && (
          <p role="status" className="status-msg status-success">
            {messages.sources.addAssertionCreated}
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