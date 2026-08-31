"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";

type Status = "idle" | "success" | "error";

export type RelationFormPerson = {
  id: string;
  displayForm: string;
};

export function CreateRelationForm({
  treeId,
  persons,
}: {
  treeId: string;
  persons: RelationFormPerson[];
}) {
  const router = useRouter();
  const [type, setType] = useState<"UNION" | "PARENT_CHILD">("UNION");
  const [person1, setPerson1] = useState("");
  const [person2, setPerson2] = useState("");
  const [certainty, setCertainty] = useState("HIGH");
  const [status, setStatus] = useState<Status>("idle");

  const canSubmit = persons.length >= 2 && person1 && person2 && person1 !== person2;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    const participations =
      type === "UNION"
        ? [
            { personId: person1, role: "SPOUSE", sequence: 1 },
            { personId: person2, role: "SPOUSE", sequence: 2 },
          ]
        : [
            { personId: person1, role: "PARENT" },
            { personId: person2, role: "CHILD" },
          ];

    const response = await fetch("/api/v1/relations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ treeId, type, certainty, participations }),
    });

    if (response.ok) {
      setPerson1("");
      setPerson2("");
      setStatus("success");
      router.refresh();
    } else {
      setStatus("error");
    }
  }

  return (
    <Card data-testid="create-relation-form">
      <h3 className="card-title">{messages.relations.addTitle}</h3>
      {persons.length < 2 ? (
        <p className="empty-state">{messages.relations.needTwoPersons}</p>
      ) : (
        <form onSubmit={handleSubmit} className="relation-form">
          <div className="field">
            <label className="field-label" htmlFor="relation-type">
              {messages.relations.typeLabel}
            </label>
            <select
              id="relation-type"
              className="input"
              value={type}
              onChange={(event) =>
                setType(event.target.value as "UNION" | "PARENT_CHILD")
              }
            >
              <option value="UNION">{messages.relations.typeUnion}</option>
              <option value="PARENT_CHILD">
                {messages.relations.typeParentChild}
              </option>
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="relation-person-1">
              {type === "UNION"
                ? messages.relations.person1Label
                : messages.persons.displayNameLabel}
            </label>
            <select
              id="relation-person-1"
              className="input"
              value={person1}
              onChange={(event) => setPerson1(event.target.value)}
            >
              <option value="">—</option>
              {persons.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.displayForm}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="relation-person-2">
              {type === "UNION"
                ? messages.relations.person2Label
                : messages.persons.missing}
            </label>
            <select
              id="relation-person-2"
              className="input"
              value={person2}
              onChange={(event) => setPerson2(event.target.value)}
            >
              <option value="">—</option>
              {persons.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.displayForm}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="relation-certainty">
              {messages.relations.certaintyLabel}
            </label>
            <select
              id="relation-certainty"
              className="input"
              value={certainty}
              onChange={(event) => setCertainty(event.target.value)}
            >
              <option value="HIGH">{messages.relations.certaintyHigh}</option>
              <option value="MEDIUM">
                {messages.relations.certaintyMedium}
              </option>
              <option value="LOW">{messages.relations.certaintyLow}</option>
              <option value="UNKNOWN">
                {messages.relations.certaintyUnknown}
              </option>
            </select>
          </div>

          <Button type="submit" disabled={!canSubmit}>
            {messages.relations.submit}
          </Button>

          {status === "success" && (
            <p role="status" className="status-msg status-success">
              {messages.relations.created}
            </p>
          )}
          {status === "error" && (
            <p role="alert" className="status-msg status-error">
              {messages.relations.error}
            </p>
          )}
        </form>
      )}
    </Card>
  );
}