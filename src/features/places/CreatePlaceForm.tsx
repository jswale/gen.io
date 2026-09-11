"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMessages } from "@/i18n/locale-context";
import { TextField } from "@/features/ui/TextField";
import { Button } from "@/features/ui/Button";
import { PLACE_TYPES, type PlaceType } from "@/lib/domain/places/place";

type Status = "idle" | "success" | "error";

const TYPE_OPTIONS: PlaceType[] = [
  PLACE_TYPES.COUNTRY,
  PLACE_TYPES.REGION,
  PLACE_TYPES.DEPARTMENT,
  PLACE_TYPES.CITY,
  PLACE_TYPES.PARISH,
  PLACE_TYPES.VILLAGE,
  PLACE_TYPES.HAMLET,
  PLACE_TYPES.ADDRESS,
  PLACE_TYPES.OTHER,
];

export function CreatePlaceForm({ treeId }: { treeId: string }) {
  const router = useRouter();
  const t = useMessages();
  const [name, setName] = useState("");
  const [type, setType] = useState<PlaceType>(PLACE_TYPES.CITY);
  const [status, setStatus] = useState<Status>("idle");

  const typeLabels: Record<PlaceType, string> = {
    [PLACE_TYPES.COUNTRY]: t.places.typeCountry,
    [PLACE_TYPES.REGION]: t.places.typeRegion,
    [PLACE_TYPES.DEPARTMENT]: t.places.typeDepartment,
    [PLACE_TYPES.CITY]: t.places.typeCity,
    [PLACE_TYPES.PARISH]: t.places.typeParish,
    [PLACE_TYPES.VILLAGE]: t.places.typeVillage,
    [PLACE_TYPES.HAMLET]: t.places.typeHamlet,
    [PLACE_TYPES.ADDRESS]: t.places.typeAddress,
    [PLACE_TYPES.OTHER]: t.places.typeOther,
  };

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    const response = await fetch("/api/v1/places", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ treeId, name: trimmed, type }),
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
    <form onSubmit={handleSubmit} data-testid="create-place-form" className="inline-form">
      <TextField
        label={t.places.nameLabel}
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={t.places.namePlaceholder}
      />
      <div className="field">
        <label className="field-label" htmlFor="place-type">
          {t.places.typeLabel}
        </label>
        <select
          id="place-type"
          className="input"
          value={type}
          onChange={(event) => setType(event.target.value as PlaceType)}
        >
          {TYPE_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {typeLabels[option]}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit">{t.places.submit}</Button>
      {status === "success" && (
        <p role="status" className="status-msg status-success">
          {t.places.created}
        </p>
      )}
      {status === "error" && (
        <p role="alert" className="status-msg status-error">
          {t.places.error}
        </p>
      )}
    </form>
  );
}
