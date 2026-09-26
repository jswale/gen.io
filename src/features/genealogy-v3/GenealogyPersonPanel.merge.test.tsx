import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocaleProvider } from "@/i18n/locale-context";
import { GenealogyPersonPanel } from "./GenealogyPersonPanel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const person = { id: "p1", slug: "marie-martin", displayForm: "Marie Martin", gender: "FEMALE" };

function renderPanel(canMerge: boolean) {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ results: [], events: [] }) })));
  return render(
    <LocaleProvider locale="fr">
      <GenealogyPersonPanel
        open
        treeId="t1"
        personId="p1"
        personById={new Map([["p1", person]])}
        relations={new Map()}
        onClose={() => {}}
        onOpenDetails={() => {}}
        onSelectPerson={() => {}}
        onAddRelation={() => {}}
        canMerge={canMerge}
      />
    </LocaleProvider>,
  );
}

describe("GenealogyPersonPanel — fusion", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("propose « Fusionner » aux rôles autorisés et ouvre la fenêtre de fusion", async () => {
    renderPanel(true);
    await userEvent.click(await screen.findByTestId("panel-merge-person"));
    expect(await screen.findByTestId("merge-person-modal")).toBeInTheDocument();
  });

  it("masque l'action sans droit de fusion", async () => {
    renderPanel(false);
    await screen.findByText("Marie Martin", { selector: "*" }).catch(() => null);
    expect(screen.queryByTestId("panel-merge-person")).not.toBeInTheDocument();
  });
});
