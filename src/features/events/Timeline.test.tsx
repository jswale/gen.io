import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Timeline } from "./Timeline";
import type { TimelineEvent } from "./Timeline";

describe("Timeline", () => {
  it("affiche un message quand il n'y a aucun événement", () => {
    render(<Timeline events={[]} />);

    expect(screen.getByTestId("empty-events")).toHaveTextContent(
      "Aucun événement pour cette personne.",
    );
    expect(screen.queryByTestId("timeline")).not.toBeInTheDocument();
  });

  it("affiche les événements triés par date", () => {
    const events: TimelineEvent[] = [
      {
        id: "1",
        type: "DEATH",
        date: { start: { year: 1850 } },
      },
      {
        id: "2",
        type: "BIRTH",
        date: { start: { year: 1800, approximate: true } },
      },
      {
        id: "3",
        type: "MARRIAGE",
        date: { start: { year: 1820, month: 6 } },
      },
    ];

    render(<Timeline events={events} />);

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);

    // tri : naissance (vers 1800) → mariage (juin 1820) → décès (1850)
    expect(items[0]).toHaveTextContent("Naissance");
    expect(items[0]).toHaveTextContent("vers 1800");
    expect(items[1]).toHaveTextContent("Mariage");
    expect(items[1]).toHaveTextContent("juin 1820");
    expect(items[2]).toHaveTextContent("Décès");
    expect(items[2]).toHaveTextContent("1850");
  });

  it("affiche le lieu et la description", () => {
    const events: TimelineEvent[] = [
      {
        id: "1",
        type: "BIRTH",
        date: { start: { year: 1800 } },
        place: { name: "Paris" },
        description: "né à la ferme familiale",
      },
    ];

    render(<Timeline events={events} />);

    expect(screen.getByText("Paris")).toBeInTheDocument();
    expect(screen.getByText("né à la ferme familiale")).toBeInTheDocument();
  });

  it("affiche date inconnue quand pas de date", () => {
    const events: TimelineEvent[] = [{ id: "1", type: "OTHER" }];

    render(<Timeline events={events} />);

    expect(screen.getByText("date inconnue")).toBeInTheDocument();
  });
});