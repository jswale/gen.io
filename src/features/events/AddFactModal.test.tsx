import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AddFactModal, parseFactDate, type EditingFactEvent } from "./AddFactModal";
import { messages } from "@/i18n/messages";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

function renderModal({
  onClose = vi.fn(),
  otherPersons = [] as { id: string; displayForm: string }[],
  existingFactTypes = [] as string[],
  editingEvent = undefined as EditingFactEvent | undefined,
} = {}) {
  return render(
    <AddFactModal
      treeId="tree-1"
      personId="person-1"
      personName="Jean Martin"
      places={[{ id: "place-1", name: "Paris" }]}
      otherPersons={otherPersons}
      existingFactTypes={existingFactTypes}
      editingEvent={editingEvent}
      onClose={onClose}
    />,
  );
}

describe("parseFactDate", () => {
  it("accepte une date vide", () => {
    expect(parseFactDate("")).toEqual({ ok: true, value: undefined });
  });

  it("accepte une date valide jj/mm/aaaa", () => {
    expect(parseFactDate("05/03/1928")).toEqual({
      ok: true,
      value: { year: 1928, month: 3, day: 5 },
    });
  });

  it("accepte un mois/année", () => {
    expect(parseFactDate("05/1928")).toEqual({
      ok: true,
      value: { year: 1928, month: 5 },
    });
  });

  it("accepte une année seule", () => {
    expect(parseFactDate("1928")).toEqual({ ok: true, value: { year: 1928 } });
  });

  it("refuse un format incorrect", () => {
    expect(parseFactDate("1928-03-05")).toEqual({ ok: false });
    expect(parseFactDate("03/28")).toEqual({ ok: false });
  });

  it("refuse une date calendaire impossible", () => {
    expect(parseFactDate("30/02/1928")).toEqual({ ok: false });
    expect(parseFactDate("32/01/1928")).toEqual({ ok: false });
    expect(parseFactDate("05/13/1928")).toEqual({ ok: false });
    expect(parseFactDate("13/1928")).toEqual({ ok: false });
  });

  it("accepte le 29 février une année bissextile", () => {
    expect(parseFactDate("29/02/2000")).toEqual({
      ok: true,
      value: { year: 2000, month: 2, day: 29 },
    });
  });
});

describe("AddFactModal", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("affiche le titre et le sous-titre", () => {
    renderModal();

    expect(screen.getByText(messages.events.addFactModalTitle)).toBeInTheDocument();
    expect(
      screen.getByText(messages.events.addFactModalSubtitle.replace("{name}", "Jean Martin")),
    ).toBeInTheDocument();
  });

  it("regroupe les types de fait en « courants » et « autres », avec les faits gérables GEDCOM historiques présents", async () => {
    const user = userEvent.setup();
    renderModal();

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);

    const listbox = screen.getByRole("listbox");

    expect(screen.getByText(messages.events.factTypeGroupCommon)).toBeInTheDocument();
    expect(screen.getByText(messages.events.factTypeGroupOther)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: messages.events.typeBirth }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: messages.events.typeCustomEvent }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: messages.events.typeResidence }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: messages.events.typeMilitary }),
    ).toBeInTheDocument();
    expect(listbox).toBeInTheDocument();
  });

  it("exclut de la liste un fait unique dans une vie déjà présent dans la chronologie", async () => {
    const user = userEvent.setup();
    renderModal({ existingFactTypes: ["BIRTH"] });

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    // La naissance étant déjà enregistrée, elle ne doit plus être le choix
    // par défaut : le décès (jamais encore enregistré) est proposé à la place.
    expect(typeInput).toHaveValue(messages.events.typeDeath);

    await user.click(typeInput);
    expect(screen.queryByRole("option", { name: messages.events.typeBirth })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: messages.events.typeDeath })).toBeInTheDocument();
  });

  it("ne masque pas un fait qui peut survenir plusieurs fois même s'il est déjà présent", async () => {
    const user = userEvent.setup();
    renderModal({ existingFactTypes: ["RESIDENCE"] });

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);
    expect(screen.getByRole("option", { name: messages.events.typeResidence })).toBeInTheDocument();
  });

  it("retombe sur le mariage si naissance et décès sont déjà tous les deux enregistrés", () => {
    renderModal({ existingFactTypes: ["BIRTH", "DEATH"] });

    expect(screen.getByLabelText(messages.events.factTypeLabel)).toHaveValue(
      messages.events.typeMarriage,
    );
  });

  it("filtre les options par la saisie, insensible aux accents", async () => {
    const user = userEvent.setup();
    renderModal();

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);
    await user.type(typeInput, "evenement");

    expect(screen.getByRole("option", { name: messages.events.typeCustomEvent })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: messages.events.typeBirth })).not.toBeInTheDocument();
  });

  it("sélectionne un type de fait niche en cliquant dessus", async () => {
    const user = userEvent.setup();
    renderModal();

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);
    await user.type(typeInput, "adoption");
    await user.click(screen.getByRole("option", { name: messages.events.typeAdoption }));

    expect(typeInput).toHaveValue(messages.events.typeAdoption);
  });

  it("affiche une erreur et bloque la soumission pour une date au format invalide", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderModal();

    await user.type(screen.getByLabelText(messages.events.dateLabel), "31/02/1928");
    expect(screen.getByText(messages.events.dateInvalid)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.events.submit })).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("crée le fait avec la date saisie et ferme la fenêtre", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ event: { id: "event-new" } }) });
    vi.stubGlobal("fetch", fetchMock);
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderModal({ onClose });

    await user.type(screen.getByLabelText(messages.events.dateLabel), "05/03/1928");
    await user.click(screen.getByRole("button", { name: messages.events.submit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/events",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "tree-1",
          personId: "person-1",
          type: "BIRTH",
          date: { start: { year: 1928, month: 3, day: 5 } },
        }),
      }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("permet de saisir une année seule", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ event: { id: "event-new" } }) });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderModal();

    await user.type(screen.getByLabelText(messages.events.dateLabel), "1928");
    await user.click(screen.getByRole("button", { name: messages.events.submit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/events",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "tree-1",
          personId: "person-1",
          type: "BIRTH",
          date: { start: { year: 1928 } },
        }),
      }),
    );
  });

  it("ne propose pas de sélection de partenaire pour une naissance", () => {
    renderModal({ otherPersons: [{ id: "person-2", displayForm: "Marie Martin" }] });

    expect(screen.queryByLabelText(messages.events.factPartnerLabel)).not.toBeInTheDocument();
  });

  it("propose de sélectionner l'autre personne pour un mariage et l'envoie en participant", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ event: { id: "event-new" } }) });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderModal({ otherPersons: [{ id: "person-2", displayForm: "Marie Martin" }] });

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);
    await user.click(screen.getByRole("option", { name: messages.events.typeMarriage }));

    const partnerInput = screen.getByLabelText(messages.events.factPartnerLabel);
    await user.click(partnerInput);
    await user.type(partnerInput, "marie");
    await user.click(screen.getByRole("option", { name: "Marie Martin" }));
    expect(partnerInput).toHaveValue("Marie Martin");
    await user.type(screen.getByLabelText(messages.events.dateLabel), "15/06/1950");
    await user.click(screen.getByRole("button", { name: messages.events.submit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/events",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "tree-1",
          personId: "person-1",
          type: "MARRIAGE",
          date: { start: { year: 1950, month: 6, day: 15 } },
          participants: [{ personId: "person-2", role: "SPOUSE" }],
        }),
      }),
    );
  });

  it("filtre les personnes proposées comme partenaire par la saisie", async () => {
    const user = userEvent.setup();
    renderModal({
      otherPersons: [
        { id: "person-2", displayForm: "Marie Martin" },
        { id: "person-3", displayForm: "Louise Dupont" },
      ],
    });

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);
    await user.click(screen.getByRole("option", { name: messages.events.typeMarriage }));

    const partnerInput = screen.getByLabelText(messages.events.factPartnerLabel);
    await user.click(partnerInput);
    expect(screen.getByRole("option", { name: "Marie Martin" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Louise Dupont" })).toBeInTheDocument();

    await user.type(partnerInput, "loui");
    expect(screen.getByRole("option", { name: "Louise Dupont" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Marie Martin" })).not.toBeInTheDocument();
  });

  it("propose de créer une nouvelle personne même quand l'arbre n'a personne d'autre", async () => {
    const user = userEvent.setup();
    renderModal({ otherPersons: [] });

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);
    await user.click(screen.getByRole("option", { name: messages.events.typeMarriage }));

    expect(
      screen.getByRole("button", { name: messages.events.factPartnerCreateAction }),
    ).toBeInTheDocument();
  });

  it("ne crée la nouvelle personne qu'à la validation du fait, pas en tapant son nom", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderModal({ otherPersons: [] });

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);
    await user.click(screen.getByRole("option", { name: messages.events.typeMarriage }));

    await user.click(
      screen.getByRole("button", { name: messages.events.factPartnerCreateAction }),
    );
    await user.type(screen.getByLabelText(messages.persons.givenNamesLabel), "Marie");
    await user.type(screen.getByLabelText(messages.persons.surnameLabel), "Durand");

    // Tant que le formulaire n'est pas soumis, aucune requête n'a dû partir :
    // on ne veut pas créer de personne isolée si la fenêtre est annulée.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("crée la nouvelle personne à la soumission et l'envoie comme participant", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ person: { id: "person-new" } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ event: { id: "event-new" } }) });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderModal({ otherPersons: [] });

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);
    await user.click(screen.getByRole("option", { name: messages.events.typeMarriage }));

    await user.click(
      screen.getByRole("button", { name: messages.events.factPartnerCreateAction }),
    );
    await user.type(screen.getByLabelText(messages.persons.givenNamesLabel), "Marie");
    await user.type(screen.getByLabelText(messages.persons.surnameLabel), "Durand");
    await user.type(screen.getByLabelText(messages.events.dateLabel), "15/06/1950");
    await user.click(screen.getByRole("button", { name: messages.events.submit }));

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/v1/persons",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "tree-1",
          name: { givenNames: ["Marie"], surnameParts: ["Durand"] },
        }),
      }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/v1/events",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "tree-1",
          personId: "person-1",
          type: "MARRIAGE",
          date: { start: { year: 1950, month: 6, day: 15 } },
          participants: [{ personId: "person-new", role: "SPOUSE" }],
        }),
      }),
    );
  });

  it("revient à la recherche de personne existante depuis le formulaire de création", async () => {
    const user = userEvent.setup();
    renderModal({ otherPersons: [{ id: "person-2", displayForm: "Marie Martin" }] });

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);
    await user.click(screen.getByRole("option", { name: messages.events.typeMarriage }));
    await user.click(
      screen.getByRole("button", { name: messages.events.factPartnerCreateAction }),
    );
    expect(screen.getByLabelText(messages.persons.givenNamesLabel)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: messages.events.factPartnerUseExisting }));
    expect(screen.getByLabelText(messages.events.factPartnerLabel)).toBeInTheDocument();
    expect(screen.queryByLabelText(messages.persons.givenNamesLabel)).not.toBeInTheDocument();
  });

  it("retire la sélection de partenaire quand on revient à un type sans partenaire", async () => {
    const user = userEvent.setup();
    renderModal({ otherPersons: [{ id: "person-2", displayForm: "Marie Martin" }] });

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);
    await user.click(screen.getByRole("option", { name: messages.events.typeMarriage }));
    expect(screen.getByLabelText(messages.events.factPartnerLabel)).toBeInTheDocument();

    await user.click(typeInput);
    await user.click(screen.getByRole("option", { name: messages.events.typeBirth }));
    expect(screen.queryByLabelText(messages.events.factPartnerLabel)).not.toBeInTheDocument();
  });

  it("demande un nom de fait pour un événement personnalisé et bloque la soumission tant qu'il est vide", async () => {
    const user = userEvent.setup();
    renderModal();

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);
    await user.click(screen.getByRole("option", { name: messages.events.typeCustomEvent }));

    expect(screen.getByLabelText(messages.events.customTitleLabel)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.events.submit })).toBeDisabled();

    await user.type(screen.getByLabelText(messages.events.customTitleLabel), "Départ à la retraite");
    expect(screen.getByRole("button", { name: messages.events.submit })).not.toBeDisabled();
  });

  it("propose une personne associée optionnelle pour un événement personnalisé et l'envoie avec le rôle OTHER", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ event: { id: "event-new" } }) });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderModal({ otherPersons: [{ id: "person-2", displayForm: "Paul Petit" }] });

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);
    await user.click(screen.getByRole("option", { name: messages.events.typeCustomEvent }));

    await user.type(screen.getByLabelText(messages.events.customTitleLabel), "Départ à la retraite");
    const personInput = screen.getByLabelText(messages.events.factOptionalPersonLabel);
    await user.click(personInput);
    await user.click(screen.getByRole("option", { name: "Paul Petit" }));
    await user.click(screen.getByRole("button", { name: messages.events.submit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/events",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "tree-1",
          personId: "person-1",
          type: "CUSTOM_EVENT",
          title: "Départ à la retraite",
          participants: [{ personId: "person-2", role: "OTHER" }],
        }),
      }),
    );
  });

  it("permet de soumettre un événement personnalisé sans personne associée", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ event: { id: "event-new" } }) });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderModal();

    const typeInput = screen.getByLabelText(messages.events.factTypeLabel);
    await user.click(typeInput);
    await user.click(screen.getByRole("option", { name: messages.events.typeCustomEvent }));
    await user.type(screen.getByLabelText(messages.events.customTitleLabel), "Départ à la retraite");
    await user.click(screen.getByRole("button", { name: messages.events.submit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/events",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "tree-1",
          personId: "person-1",
          type: "CUSTOM_EVENT",
          title: "Départ à la retraite",
        }),
      }),
    );
  });

  it("pré-remplit le formulaire à partir du fait édité et affiche le titre/bouton de modification", () => {
    renderModal({
      editingEvent: {
        id: "event-1",
        type: "MARRIAGE",
        date: { start: { year: 1950, month: 6, day: 15 } },
        place: { id: "place-2", name: "Lyon" },
        description: "Un beau mariage.",
        partner: { id: "person-2", displayForm: "Marie Martin" },
      },
      otherPersons: [{ id: "person-2", displayForm: "Marie Martin" }],
    });

    expect(screen.getByText(messages.events.editFactModalTitle)).toBeInTheDocument();
    expect(screen.getByLabelText(messages.events.factTypeLabel)).toHaveValue(messages.events.typeMarriage);
    expect(screen.getByLabelText(messages.events.dateLabel)).toHaveValue("15/06/1950");
    expect(screen.getByLabelText(messages.events.placeLabel)).toHaveValue("Lyon");
    expect(screen.getByLabelText(messages.events.descriptionLabel)).toHaveValue("Un beau mariage.");
    expect(screen.getByLabelText(messages.events.factPartnerLabel)).toHaveValue("Marie Martin");
    expect(screen.getByRole("button", { name: messages.events.saveContentSubmit })).toBeInTheDocument();
  });

  it("pré-remplit une année seule sans jour ni mois", () => {
    renderModal({
      editingEvent: {
        id: "event-1",
        type: "BIRTH",
        date: { start: { year: 1928 } },
      },
    });

    expect(screen.getByLabelText(messages.events.dateLabel)).toHaveValue("1928");
  });

  it("envoie une requête PATCH avec les valeurs modifiées et referme la fenêtre", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ event: { id: "event-1" } }) });
    vi.stubGlobal("fetch", fetchMock);
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderModal({
      onClose,
      otherPersons: [{ id: "person-2", displayForm: "Marie Martin" }],
      editingEvent: {
        id: "event-1",
        type: "MARRIAGE",
        date: { start: { year: 1950, month: 6, day: 15 } },
        partner: { id: "person-2", displayForm: "Marie Martin" },
      },
    });

    const dateInput = screen.getByLabelText(messages.events.dateLabel);
    await user.clear(dateInput);
    await user.type(dateInput, "20/06/1950");
    await user.click(screen.getByRole("button", { name: messages.events.saveContentSubmit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/events/event-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          type: "MARRIAGE",
          title: null,
          date: { start: { year: 1950, month: 6, day: 20 } },
          placeId: null,
          description: null,
          participants: [{ personId: "person-2", role: "SPOUSE" }],
        }),
      }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("envoie participants: [] pour retirer le partenaire lors de la modification", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ event: { id: "event-1" } }) });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderModal({
      otherPersons: [{ id: "person-2", displayForm: "Marie Martin" }],
      editingEvent: {
        id: "event-1",
        type: "MARRIAGE",
        date: { start: { year: 1950 } },
        partner: { id: "person-2", displayForm: "Marie Martin" },
      },
    });

    const partnerInput = screen.getByLabelText(messages.events.factPartnerLabel);
    await user.clear(partnerInput);
    await user.click(screen.getByRole("button", { name: messages.events.saveContentSubmit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/events/event-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          type: "MARRIAGE",
          title: null,
          date: { start: { year: 1950 } },
          placeId: null,
          description: null,
          participants: [],
        }),
      }),
    );
  });

  it("envoie le nom du fait modifié pour un événement personnalisé", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ event: { id: "event-1" } }) });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderModal({
      editingEvent: {
        id: "event-1",
        type: "CUSTOM_EVENT",
        title: "Départ à la retraite",
        date: { start: { year: 1990 } },
      },
    });

    const titleInput = screen.getByLabelText(messages.events.customTitleLabel);
    expect(titleInput).toHaveValue("Départ à la retraite");
    await user.clear(titleInput);
    await user.type(titleInput, "Remise de médaille");
    await user.click(screen.getByRole("button", { name: messages.events.saveContentSubmit }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/events/event-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          type: "CUSTOM_EVENT",
          title: "Remise de médaille",
          date: { start: { year: 1990 } },
          placeId: null,
          description: null,
          participants: [],
        }),
      }),
    );
  });

  it("affiche les fichiers déjà attachés au fait en édition", () => {
    renderModal({
      editingEvent: {
        id: "event-1",
        type: "BIRTH",
        media: [
          { id: "media-1", type: "PHOTO", title: "Acte de naissance encadré" },
          { id: "media-2", type: "DOCUMENT", title: "Acte de naissance" },
        ],
      },
    });

    expect(screen.getByText(messages.events.existingMediaLabel)).toBeInTheDocument();
    expect(screen.getByAltText("Acte de naissance encadré")).toBeInTheDocument();
    expect(screen.getByText("Acte de naissance")).toBeInTheDocument();
  });

  it("ne montre pas la section des fichiers existants quand il n'y en a pas", () => {
    renderModal({ editingEvent: { id: "event-1", type: "BIRTH", media: [] } });

    expect(screen.queryByText(messages.events.existingMediaLabel)).not.toBeInTheDocument();
  });

  it("supprime un fichier existant depuis la fenêtre d'édition", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderModal({
      editingEvent: {
        id: "event-1",
        type: "BIRTH",
        media: [{ id: "media-1", type: "PHOTO", title: "Acte de naissance" }],
      },
    });

    // La puce de suppression du fichier et le bouton « Supprimer » (du fait)
    // partagent le même libellé accessible : on cible le premier via son
    // attribut title, unique à ce bouton.
    await user.click(screen.getByTitle(messages.events.deleteContentSubmit));

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/media/media-1", { method: "DELETE" });
    expect(screen.queryByAltText("Acte de naissance")).not.toBeInTheDocument();
  });

  it("ne propose pas de supprimer le fait à la création", () => {
    renderModal();

    expect(
      screen.queryByRole("button", { name: messages.events.deleteFactAction }),
    ).not.toBeInTheDocument();
  });

  it("demande confirmation avant de supprimer un fait, avec l'avertissement sur les fichiers", async () => {
    const user = userEvent.setup();
    renderModal({ editingEvent: { id: "event-1", type: "BIRTH" } });

    await user.click(screen.getByRole("button", { name: messages.events.deleteFactAction }));

    expect(screen.getByText(messages.events.deleteFactConfirm)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: messages.events.saveContentSubmit }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: messages.events.deleteContentSubmit }),
    ).toBeInTheDocument();
  });

  it("annule la suppression et revient au formulaire normal", async () => {
    const user = userEvent.setup();
    renderModal({ editingEvent: { id: "event-1", type: "BIRTH" } });

    await user.click(screen.getByRole("button", { name: messages.events.deleteFactAction }));
    await user.click(screen.getByRole("button", { name: messages.events.cancel }));

    expect(screen.queryByText(messages.events.deleteFactConfirm)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.events.saveContentSubmit })).toBeInTheDocument();
  });

  it("supprime le fait après confirmation et ferme la fenêtre", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderModal({ onClose, editingEvent: { id: "event-1", type: "BIRTH" } });

    await user.click(screen.getByRole("button", { name: messages.events.deleteFactAction }));
    await user.click(screen.getByRole("button", { name: messages.events.deleteContentSubmit }));

    expect(fetchMock).toHaveBeenCalledWith("/api/v1/events/event-1", { method: "DELETE" });
    expect(onClose).toHaveBeenCalled();
  });
});
