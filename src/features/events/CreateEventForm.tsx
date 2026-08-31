"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { messages } from "@/i18n/messages";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";
import { Card } from "@/features/ui/Card";

type Status = "idle" | "success" | "error";

export type EventFormPlace = {
  id: string;
  name: string;
};

export function CreateEventForm({
  treeId,
  personId,
  places,
}: {
  treeId: string;
  personId: string;
  places: EventFormPlace[];
}) {
  const router = useRouter();
  const [type, setType] = useState("BIRTH");
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");
  const [approximate, setApproximate] = useState(false);
  const [placeId, setPlaceId] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  const yearValue = parseInt(year, 10);
  const hasDate = year.trim() !== "" || month !== "" || day.trim() !== "";
  const validYear = year.trim() === "" || Number.isInteger(yearValue);
  const canSubmit = (hasDate || description.trim() !== "" || placeId !== "")
    && validYear;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validYear) return;

    const date = hasDate
      ? {
          start: {
            ...(yearValue !== undefined && Number.isInteger(yearValue)
              ? { year: yearValue }
              : {}),
            ...(month !== "" ? { month: parseInt(month, 10) } : {}),
            ...(day.trim() !== "" ? { day: parseInt(day, 10) } : {}),
            ...(approximate ? { approximate: true } : {}),
          },
        }
      : undefined;

    const response = await fetch("/api/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        treeId,
        personId,
        type,
        ...(date ? { date } : {}),
        ...(placeId ? { placeId } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
      }),
    });

    if (response.ok) {
      setYear("");
      setMonth("");
      setDay("");
      setApproximate(false);
      setPlaceId("");
      setDescription("");
      setStatus("success");
      router.refresh();
    } else {
      setStatus("error");
    }
  }

  return (
    <Card data-testid="create-event-form">
      <h3 className="card-title">{messages.events.addTitle}</h3>
      <form onSubmit={handleSubmit} className="relation-form">
        <div className="field">
          <label className="field-label" htmlFor="event-type">
            {messages.events.typeLabel}
          </label>
          <select
            id="event-type"
            className="input"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="BIRTH">{messages.events.typeBirth}</option>
            <option value="DEATH">{messages.events.typeDeath}</option>
            <option value="MARRIAGE">{messages.events.typeMarriage}</option>
            <option value="RESIDENCE">{messages.events.typeResidence}</option>
            <option value="OCCUPATION">{messages.events.typeOccupation}</option>
            <option value="MILITARY">{messages.events.typeMilitary}</option>
            <option value="BURIAL">{messages.events.typeBurial}</option>
            <option value="OTHER">{messages.events.typeOther}</option>
          </select>
        </div>

        <TextField
          label={messages.events.yearLabel}
          inputMode="numeric"
          placeholder={messages.events.yearPlaceholder}
          value={year}
          onChange={(event) => setYear(event.target.value)}
        />

        <div className="field">
          <label className="field-label" htmlFor="event-month">
            {messages.events.monthLabel}
          </label>
          <select
            id="event-month"
            className="input"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
          >
            <option value="">{messages.events.monthNone}</option>
            {[
              "janvier",
              "février",
              "mars",
              "avril",
              "mai",
              "juin",
              "juillet",
              "août",
              "septembre",
              "octobre",
              "novembre",
              "décembre",
            ].map((name, index) => (
              <option key={name} value={index + 1}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <TextField
          label={messages.events.dayLabel}
          inputMode="numeric"
          placeholder={messages.events.dayPlaceholder}
          value={day}
          onChange={(event) => setDay(event.target.value)}
        />

        <div className="field">
          <label className="field-label" htmlFor="event-approximate">
            {messages.events.approximateLabel}
          </label>
          <input
            id="event-approximate"
            type="checkbox"
            className="input-check"
            checked={approximate}
            onChange={(event) => setApproximate(event.target.checked)}
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="event-place">
            {messages.events.placeLabel}
          </label>
          <select
            id="event-place"
            className="input"
            value={placeId}
            onChange={(event) => setPlaceId(event.target.value)}
          >
            <option value="">{messages.events.placeNone}</option>
            {places.map((place) => (
              <option key={place.id} value={place.id}>
                {place.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="event-description">
            {messages.events.descriptionLabel}
          </label>
          <input
            id="event-description"
            className="input"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={messages.events.descriptionPlaceholder}
          />
        </div>

        <Button type="submit" disabled={!canSubmit}>
          {messages.events.submit}
        </Button>

        {status === "success" && (
          <p role="status" className="status-msg status-success">
            {messages.events.created}
          </p>
        )}
        {status === "error" && (
          <p role="alert" className="status-msg status-error">
            {messages.events.error}
          </p>
        )}
      </form>
    </Card>
  );
}