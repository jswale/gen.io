/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { FamilyChart } from "@/features/genealogy/FamilyChart";
import type { GenealogyFamily } from "@/lib/domain/genealogy/tree";

const {
  createChartMock,
  updateTreeMock,
  setCardDisplayMock,
  setOnCardClickMock,
  setCardXSpacingMock,
  setCardYSpacingMock,
  setCardDimMock,
  setOrientationVerticalMock,
  setSingleParentEmptyCardMock,
  setAncestryDepthMock,
  setProgenyDepthMock,
  pushMock,
} = vi.hoisted(() => {
  const pushMock = vi.fn();
  const updateTreeMock = vi.fn();
  const setCardDisplayMock = vi.fn();
  const setOnCardClickMock = vi.fn();
  const setCardXSpacingMock = vi.fn();
  const setCardYSpacingMock = vi.fn();
  const setCardDimMock = vi.fn();
  const setOrientationVerticalMock = vi.fn();
  const setSingleParentEmptyCardMock = vi.fn();
  const setAncestryDepthMock = vi.fn();
  const setProgenyDepthMock = vi.fn();

  const card: any = {
    setCardDisplay: setCardDisplayMock,
    setOnCardClick: setOnCardClickMock,
    setCardDim: setCardDimMock,
    setCardHtml: undefined,
  };
  card.setCardHtml = vi.fn(() => card);

  const chart: any = {
    setCardXSpacing: setCardXSpacingMock,
    setCardYSpacing: setCardYSpacingMock,
    setOrientationVertical: setOrientationVerticalMock,
    setSingleParentEmptyCard: setSingleParentEmptyCardMock,
    setAncestryDepth: setAncestryDepthMock,
    setProgenyDepth: setProgenyDepthMock,
    setCardHtml: vi.fn(() => card),
    updateTree: updateTreeMock,
  };
  const createChartMock = vi.fn(() => chart);
  return {
    createChartMock,
    updateTreeMock,
    setCardDisplayMock,
    setOnCardClickMock,
    setCardXSpacingMock,
    setCardYSpacingMock,
    setCardDimMock,
    setOrientationVerticalMock,
    setSingleParentEmptyCardMock,
    setAncestryDepthMock,
    setProgenyDepthMock,
    pushMock,
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("family-chart", () => ({
  createChart: createChartMock,
}));

beforeEach(() => {
  vi.clearAllMocks();
});

const forest: GenealogyFamily[] = [
  {
    key: "pa,ma",
    adults: [
      {
        id: "pa",
        slug: "pa",
        displayForm: "Pa",
        givenNames: ["Pa"],
        surnameParts: ["Durand"],
        gender: "MALE",
        birthYear: 1950,
      },
      {
        id: "ma",
        slug: "ma",
        displayForm: "Ma",
        givenNames: ["Ma"],
        surnameParts: ["Durand"],
        gender: "FEMALE",
      },
    ],
    children: [{ kind: "leaf", person: { id: "ka", slug: "ka", displayForm: "Ka", gender: "MALE" } }],
    parents: [],
  },
];

describe("FamilyChart", () => {
  it("initialise family-chart avec la forêt convertie", async () => {
    render(<FamilyChart forest={forest} />);

    await waitFor(() => expect(createChartMock).toHaveBeenCalledTimes(1));

    const [container, data] = createChartMock.mock.calls[0] as unknown as [HTMLElement, any[]];
    expect(container).toHaveAttribute("data-testid", "family-chart");
    expect(data.map((d: any) => d.id)).toEqual(["pa", "ma", "ka"]);
    expect(createChartMock).toHaveBeenCalledTimes(1);
    expect(setOrientationVerticalMock).toHaveBeenCalledTimes(1);
    expect(setSingleParentEmptyCardMock).toHaveBeenCalledWith(false);
    expect(setCardDimMock).toHaveBeenCalledWith({
      w: 140,
      h: 60,
      text_x: 10,
      text_y: 12,
      img_w: 40,
      img_h: 40,
      img_x: 3,
      img_y: 3,
    });
    expect(setCardXSpacingMock).toHaveBeenCalledWith(460);
    expect(setCardYSpacingMock).toHaveBeenCalledWith(200);
    expect(setAncestryDepthMock).toHaveBeenCalledWith(30);
    expect(setProgenyDepthMock).toHaveBeenCalledWith(30);
    expect(setCardDisplayMock).toHaveBeenCalledWith([
      ["first name", "last name"],
      ["years"],
    ]);
    expect(setOnCardClickMock).toHaveBeenCalledTimes(1);
    expect(updateTreeMock).toHaveBeenCalledWith({
      initial: true,
      tree_position: "fit",
    });
  });

  it("transmet les relations exactes de la forêt", async () => {
    render(<FamilyChart forest={forest} />);

    await waitFor(() => expect(createChartMock).toHaveBeenCalledTimes(1));
    const data: any[] = (createChartMock.mock.calls as unknown as any[][])[0][1];
    const pa = data.find((d: any) => d.id === "pa");
    expect(pa.data).toMatchObject({
      gender: "M",
      "first name": "Pa",
      "last name": "Durand",
      years: "1950 – ?",
      slug: "pa",
    });
    expect(pa.rels.children).toEqual(["ka"]);
    expect(pa.rels.spouses).toEqual(["ma"]);
    const ka = data.find((d: any) => d.id === "ka");
    expect(ka.rels.parents).toEqual(["pa", "ma"]);
  });

  it("redirige vers la fiche de la personne au clic sur une carte", async () => {
    render(<FamilyChart forest={forest} />);

    await waitFor(() => expect(setOnCardClickMock).toHaveBeenCalledTimes(1));
    const onClick = setOnCardClickMock.mock.calls[0][0];
    const stopPropagation = vi.fn();
    onClick({ stopPropagation }, { data: { data: { slug: "pa" } } });
    expect(stopPropagation).toHaveBeenCalled();
    expect(pushMock).toHaveBeenCalledWith("/people/pa");
  });

  it("n'effectue aucune navigation sans slug", async () => {
    render(<FamilyChart forest={forest} />);

    await waitFor(() => expect(setOnCardClickMock).toHaveBeenCalledTimes(1));
    const onClick = setOnCardClickMock.mock.calls[0][0];
    onClick({ stopPropagation: vi.fn() }, { data: { data: { slug: "" } } });
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("affiche un message si la forêt est vide", () => {
    render(<FamilyChart forest={[]} />);

    expect(screen.getByTestId("empty-family-chart")).toBeInTheDocument();
    expect(createChartMock).not.toHaveBeenCalled();
  });

  it("recrée le chart quand la forêt change", async () => {
    const { rerender } = render(<FamilyChart forest={forest} />);
    await waitFor(() => expect(createChartMock).toHaveBeenCalledTimes(1));

    const otherForest: GenealogyFamily[] = [
      {
        key: "za",
        adults: [{ id: "za", slug: "za", displayForm: "Za", gender: "FEMALE" }],
        children: [],
        parents: [],
      },
    ];
    rerender(<FamilyChart forest={otherForest} />);

    await waitFor(() => expect(createChartMock).toHaveBeenCalledTimes(2));
    const data = (createChartMock.mock.calls as unknown as any[][])[1][1];
    expect(data.map((d: any) => d.id)).toEqual(["za"]);
  });
});