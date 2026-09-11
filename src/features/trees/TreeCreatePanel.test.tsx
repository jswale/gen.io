import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TreeCreatePanel } from "./TreeCreatePanel";
import { LocaleProvider } from "@/i18n/locale-context";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function renderWithLocale(ui: React.ReactNode) {
  render(<LocaleProvider locale="fr">{ui}</LocaleProvider>);
}

describe("TreeCreatePanel", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("n'affiche aucune popup au départ", () => {
    renderWithLocale(<TreeCreatePanel />);

    expect(screen.queryByTestId("gedcom-import")).not.toBeInTheDocument();
  });

  it("le bouton « Créer un arbre » renvoie vers l'assistant /trees/new", () => {
    renderWithLocale(<TreeCreatePanel />);

    expect(screen.getByTestId("open-create-tree")).toHaveAttribute("href", "/trees/new");
  });

  it("ouvre la popup d'import au clic sur son bouton", async () => {
    const user = userEvent.setup();
    renderWithLocale(<TreeCreatePanel />);

    await user.click(screen.getByTestId("open-import"));
    expect(screen.getByTestId("gedcom-import")).toBeInTheDocument();
  });

  it("referme la popup d'import en recliquant sur son bouton", async () => {
    const user = userEvent.setup();
    renderWithLocale(<TreeCreatePanel />);

    await user.click(screen.getByTestId("open-import"));
    expect(screen.getByTestId("gedcom-import")).toBeInTheDocument();

    await user.click(screen.getByTestId("open-import"));
    expect(screen.queryByTestId("gedcom-import")).not.toBeInTheDocument();
  });
});
