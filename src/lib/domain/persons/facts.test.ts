import { describe, expect, it } from "vitest";

import { EVENT_TYPES } from "@/lib/domain/events/event";
import { eventsFromDraft, placesFromDraft, type DraftFacts } from "./facts";
import type { PersonDraft } from "./person-draft";

const base: PersonDraft = {
  name: { givenNames: ["Marie"], surnameParts: ["Dupont"] },
  gender: "FEMALE",
};

describe("placesFromDraft", () => {
  it("liste les lieux distincts et trimés", () => {
    const draft: PersonDraft = {
      ...base,
      birthPlace: "  Paris  ",
      deathPlace: "Lyon",
      deathDate: { start: { year: 1860 } },
    };
    expect(placesFromDraft(draft)).toEqual(["Paris", "Lyon"]);
  });

  it("retourne une liste vide sans lieu", () => {
    expect(placesFromDraft(base)).toEqual([]);
  });

  it("ignore le lieu de décès sans date de décès", () => {
    const draft: PersonDraft = { ...base, deathPlace: "Lyon" };
    expect(placesFromDraft(draft)).toEqual([]);
  });

  it("dédoublonne le même lieu de naissance et de décès", () => {
    const draft: PersonDraft = {
      ...base,
      birthPlace: "Paris",
      deathPlace: "Paris",
      deathDate: { start: { year: 1860 } },
    };
    expect(placesFromDraft(draft)).toEqual(["Paris"]);
  });
});

describe("eventsFromDraft", () => {
  it("ne crée pas d'événement sans date ni lieu", () => {
    expect(eventsFromDraft(base, {})).toEqual([]);
  });

  it("crée un événement BIRTH avec date et lieu", () => {
    const draft: PersonDraft = {
      ...base,
      birthDate: { start: { year: 1800 } },
      birthPlace: "Paris",
    };
    const events = eventsFromDraft(draft, { Paris: "place-1" });
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe(EVENT_TYPES.BIRTH);
    expect(events[0].date).toEqual({ start: { year: 1800 } });
    expect(events[0].placeId).toBe("place-1");
  });

  it("crée un événement DEATH quand une date de décès existe", () => {
    const draft: PersonDraft = { ...base, deathDate: { start: { year: 1860 } } };
    const events = eventsFromDraft(draft, {});
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe(EVENT_TYPES.DEATH);
    expect(events[0].date).toEqual({ start: { year: 1860 } });
  });

  it("ne crée pas d'événement DEATH sans date de décès", () => {
    const draft: PersonDraft = { ...base, deathPlace: "Lyon" };
    expect(eventsFromDraft(draft, {})).toEqual([]);
  });

  it("ignore un lieu sans identifiant créé", () => {
    const draft: PersonDraft = { ...base, birthPlace: "Paris" };
    const events = eventsFromDraft(draft, {});
    expect(events).toHaveLength(1);
    expect(events[0].placeId).toBeUndefined();
  });

  it("produit BIRTH et DEATH conjointement", () => {
    const draft: PersonDraft = {
      ...base,
      birthDate: { start: { year: 1800 } },
      deathDate: { start: { year: 1860 } },
    };
    const events: DraftFacts["events"] = eventsFromDraft(draft, {});
    expect(events.map((e) => e.type)).toEqual([
      EVENT_TYPES.BIRTH,
      EVENT_TYPES.DEATH,
    ]);
  });
});