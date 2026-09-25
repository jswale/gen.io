import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PersonChronology, type ChronologyEvent } from "./PersonChronology";
import { messages } from "@/i18n/messages";
import { EVENT_TYPES } from "@/lib/domain/events/event";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const baseEvents: ChronologyEvent[] = [
  {
    id: "event-birth",
    eventId: "event-birth",
    subjectId: "person-1",
    type: EVENT_TYPES.BIRTH,
    date: { start: { year: 1928 } },
    photos: [{ id: "media-1", title: "Acte de naissance encadré" }],
    documents: [{ id: "media-2", title: "Acte de naissance" }],
    sources: [{ id: "assertion-1", label: "Acte de naissance, Mairie de Paris (11e), 1928" }],
    stories: [],
  },
  {
    id: "event-death",
    eventId: "event-death",
    subjectId: "person-1",
    type: EVENT_TYPES.DEATH,
    date: { start: { year: 2004 } },
    photos: [],
    documents: [],
    sources: [],
    stories: [],
  },
  {
    id: "event-marriage",
    eventId: "event-marriage",
    subjectId: "person-1",
    type: EVENT_TYPES.MARRIAGE,
    date: undefined,
    photos: [],
    documents: [],
    sources: [],
    stories: [{ id: "story-1", title: "Le mariage de Jean et Marie", body: "Un beau jour d'été." }],
  },
];

describe("PersonChronology", () => {
  it("affiche le titre, le sous-titre et les puces de contenu", () => {
    render(
      <PersonChronology
        treeId="tree-1"
        personId="person-1"
        personName="Jean Martin"
        events={baseEvents}
        places={[]}
        otherPersons={[]}
        canEdit={false}
      />,
    );

    expect(screen.getByText(messages.events.chronologyTitle)).toBeInTheDocument();
    expect(
      screen.getByText(messages.events.chronologySubtitle.replace("{name}", "Jean Martin")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`${messages.events.contentTypePhoto} · Acte de naissance encadré`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`${messages.events.contentTypeDocument} · Acte de naissance`),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        `${messages.events.contentTypeSource} · Acte de naissance, Mairie de Paris (11e), 1928`,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`${messages.events.contentTypeStory} · Le mariage de Jean et Marie`),
    ).toBeInTheDocument();
  });

  it("masque le bouton d'ajout de contenu en lecture seule", () => {
    render(
      <PersonChronology
        treeId="tree-1"
        personId="person-1"
        personName="Jean Martin"
        events={baseEvents}
        places={[]}
        otherPersons={[]}
        canEdit={false}
      />,
    );

    expect(
      screen.queryByRole("button", { name: `+ ${messages.events.addContentAction}` }),
    ).not.toBeInTheDocument();
  });

  it("affiche le bouton d'ajout de contenu quand canEdit est vrai", () => {
    render(
      <PersonChronology
        treeId="tree-1"
        personId="person-1"
        personName="Jean Martin"
        events={baseEvents}
        places={[]}
        otherPersons={[]}
        canEdit
      />,
    );

    expect(
      screen.getAllByRole("button", { name: `+ ${messages.events.addContentAction}` }).length,
    ).toBe(baseEvents.length);
  });

  it("ouvre la fenêtre d'ajout avec l'événement cliqué pré-sélectionné", async () => {
    const user = userEvent.setup();
    render(
      <PersonChronology
        treeId="tree-1"
        personId="person-1"
        personName="Jean Martin"
        events={baseEvents}
        places={[]}
        otherPersons={[]}
        canEdit
      />,
    );

    const triggers = screen.getAllByRole("button", {
      name: `+ ${messages.events.addContentAction}`,
    });
    // Ordre chronologique : naissance (1928), mariage (sans date, juste
    // avant le décès), décès (2004) — index 2.
    await user.click(triggers[2]);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText(messages.events.linkedEventLabel)).toHaveValue("event-death");
  });

  it("affiche le suffixe « de {name} » pour un événement d'un proche et garde son bouton d'ajout", () => {
    const eventsWithRelative: ChronologyEvent[] = [
      ...baseEvents,
      {
        // id est composite (clé React) ; eventId est le véritable id en base,
        // distinct, à envoyer à l'API lors de l'ajout de contenu.
        id: "real-event-id-person-2",
        eventId: "real-event-id",
        subjectId: "person-2",
        type: EVENT_TYPES.BIRTH,
        date: { start: { year: 1958 } },
        relativePerson: { id: "person-2", slug: "pierre-martin", displayForm: "Pierre Martin" },
        photos: [],
        documents: [],
        sources: [],
        stories: [],
      },
    ];

    render(
      <PersonChronology
        treeId="tree-1"
        personId="person-1"
        personName="Jean Martin"
        events={eventsWithRelative}
        places={[]}
        otherPersons={[]}
        canEdit
      />,
    );

    expect(
      screen.getByText(
        (_, element) =>
          element?.className === "person-chronology-label" &&
          element.textContent!.replace(/\s+/g, " ").trim().startsWith(
            `${messages.events.typeBirth} ${messages.events.ofPersonSuffix.replace("{name}", "Pierre Martin")}`,
          ),
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pierre Martin" })).toHaveAttribute(
      "href",
      "/people/pierre-martin",
    );
    // Le bouton d'ajout de contenu est disponible sur toutes les lignes,
    // y compris celles des événements d'un proche.
    expect(
      screen.getAllByRole("button", { name: `+ ${messages.events.addContentAction}` }).length,
    ).toBe(eventsWithRelative.length);
  });

  it("utilise le véritable eventId (pas la clé composite) et le proche comme sujet en cliquant sur sa ligne", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const eventsWithRelative: ChronologyEvent[] = [
      {
        id: "real-event-id-person-2",
        eventId: "real-event-id",
        subjectId: "person-2",
        type: EVENT_TYPES.BIRTH,
        date: { start: { year: 1958 } },
        relativePerson: { id: "person-2", slug: "pierre-martin", displayForm: "Pierre Martin" },
        photos: [],
        documents: [],
        sources: [],
        stories: [],
      },
    ];

    render(
      <PersonChronology
        treeId="tree-1"
        personId="person-1"
        personName="Jean Martin"
        events={eventsWithRelative}
        places={[]}
        otherPersons={[]}
        canEdit
      />,
    );

    await user.click(screen.getByRole("button", { name: `+ ${messages.events.addContentAction}` }));
    expect(screen.getByLabelText(messages.events.linkedEventLabel)).toHaveValue("real-event-id");

    // Choisir "Source" puis soumettre : le contenu doit être rattaché au
    // proche (person-2, sujet de l'événement), pas à la personne consultée
    // (Jean Martin) — c'est le point central de ce test.
    await user.click(screen.getByRole("button", { name: messages.events.contentTypeSource }));
    await user.type(
      screen.getByPlaceholderText(messages.events.sourceReferencePlaceholder),
      "Acte de naissance",
    );
    await user.click(screen.getByRole("button", { name: messages.events.addContentSubmit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/assertions",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "tree-1",
          subjectId: "person-2",
          eventId: "real-event-id",
          predicate: "OTHER",
          value: "Acte de naissance",
          sourceTitle: "Acte de naissance",
          confidence: "MEDIUM",
        }),
      }),
    );
    vi.unstubAllGlobals();
  });

  it("affiche « {fait} avec {nom} » pour un fait qui implique une autre personne", () => {
    const eventsWithPartner: ChronologyEvent[] = [
      {
        id: "event-marriage-2",
        eventId: "event-marriage-2",
        subjectId: "person-1",
        type: EVENT_TYPES.MARRIAGE,
        date: { start: { year: 1950 } },
        otherParticipants: [
          { id: "person-russel", slug: "russel-swale", displayForm: "Russel Swale" },
        ],
        photos: [],
        documents: [],
        sources: [],
        stories: [],
      },
    ];

    render(
      <PersonChronology
        treeId="tree-1"
        personId="person-1"
        personName="Sarah Swale"
        events={eventsWithPartner}
        places={[]}
        otherPersons={[]}
        canEdit={false}
      />,
    );

    expect(
      screen.getByText(
        (_, element) =>
          element?.className === "person-chronology-label" &&
          element.textContent!.replace(/\s+/g, " ").trim().startsWith(
            `${messages.events.typeMarriage} ${messages.events.withPersonSuffix.replace("{name}", "Russel Swale")}`,
          ),
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Russel Swale" })).toHaveAttribute(
      "href",
      "/people/russel-swale",
    );
  });

  it("affiche le nom personnalisé d'un événement personnalisé à la place du libellé générique", () => {
    const customEvents: ChronologyEvent[] = [
      {
        id: "event-custom",
        eventId: "event-custom",
        subjectId: "person-1",
        type: EVENT_TYPES.CUSTOM_EVENT,
        title: "Départ à la retraite",
        date: { start: { year: 1990 } },
        photos: [],
        documents: [],
        sources: [],
        stories: [],
      },
    ];

    render(
      <PersonChronology
        treeId="tree-1"
        personId="person-1"
        personName="Jean Martin"
        events={customEvents}
        places={[]}
        otherPersons={[]}
        canEdit={false}
      />,
    );

    expect(screen.getByText("Départ à la retraite")).toBeInTheDocument();
    expect(screen.queryByText(messages.events.typeCustomEvent)).not.toBeInTheDocument();
  });

  it("propose de modifier un fait de la personne consultée, mais pas ceux d'un proche", () => {
    const eventsWithRelative: ChronologyEvent[] = [
      ...baseEvents,
      {
        id: "real-event-id-person-2",
        eventId: "real-event-id",
        subjectId: "person-2",
        type: EVENT_TYPES.BIRTH,
        date: { start: { year: 1958 } },
        relativePerson: { id: "person-2", slug: "pierre-martin", displayForm: "Pierre Martin" },
        photos: [],
        documents: [],
        sources: [],
        stories: [],
      },
    ];

    render(
      <PersonChronology
        treeId="tree-1"
        personId="person-1"
        personName="Jean Martin"
        events={eventsWithRelative}
        places={[]}
        otherPersons={[]}
        canEdit
      />,
    );

    // 3 faits de Jean Martin lui-même (baseEvents) peuvent être modifiés,
    // pas celui de Pierre Martin (chronologie familiale).
    expect(
      screen.getAllByRole("button", { name: messages.events.editFactAction }).length,
    ).toBe(baseEvents.length);
  });

  it("ouvre la fenêtre de modification pré-remplie en cliquant sur « Modifier »", async () => {
    const user = userEvent.setup();
    render(
      <PersonChronology
        treeId="tree-1"
        personId="person-1"
        personName="Jean Martin"
        events={baseEvents}
        places={[]}
        otherPersons={[]}
        canEdit
      />,
    );

    const editButtons = screen.getAllByRole("button", { name: messages.events.editFactAction });
    // Ordre chronologique : naissance (1928), mariage (sans date, juste
    // avant le décès), décès (2004) — index 2.
    await user.click(editButtons[2]); // event-death : 2004

    expect(screen.getByText(messages.events.editFactModalTitle)).toBeInTheDocument();
    expect(screen.getByLabelText(messages.events.factTypeLabel)).toHaveValue(messages.events.typeDeath);
    expect(screen.getByLabelText(messages.events.dateLabel)).toHaveValue("2004");
  });

  it("affiche une puce Lieu quand le fait a un lieu renseigné", () => {
    const eventsWithPlace: ChronologyEvent[] = [
      {
        id: "event-birth-place",
        eventId: "event-birth-place",
        subjectId: "person-1",
        type: EVENT_TYPES.BIRTH,
        date: { start: { year: 1928 } },
        place: { id: "place-1", name: "Lagny", normalizedName: null },
        photos: [],
        documents: [],
        sources: [],
        stories: [],
      },
    ];

    render(
      <PersonChronology
        treeId="tree-1"
        personId="person-1"
        personName="Jean Martin"
        events={eventsWithPlace}
        places={[]}
        otherPersons={[]}
        canEdit={false}
      />,
    );

    expect(screen.getByText(`${messages.events.contentTypePlace} · Lagny`)).toBeInTheDocument();
  });
});
