import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NavBar } from "./NavBar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/trees",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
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

const mockFetch = vi.fn(() =>
  Promise.resolve({
    json: () => Promise.resolve({ unreadCount: 0 }),
  }),
);
vi.stubGlobal("fetch", mockFetch);

describe("NavBar", () => {
  it("affiche les deux entrées de navigation principales", () => {
    render(<NavBar user={{ displayName: "Testeur", email: "test@example.com" }} />);

    expect(screen.getByRole("link", { name: "Arbres" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Recherche" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sources" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Activité" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Paramètres" })).not.toBeInTheDocument();
  });

  it("marque la page courante comme active", () => {
    render(<NavBar user={{ displayName: "Testeur", email: "test@example.com" }} />);

    expect(screen.getByRole("link", { name: "Arbres" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Recherche" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("affiche l'avatar de l'utilisateur avec ses initiales", () => {
    render(<NavBar user={{ displayName: "Marie Dupont", email: "marie@example.com" }} />);

    expect(screen.getByText("MD")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Marie Dupont" })).toBeInTheDocument();
  });

  it("affiche l'avatar avec les initiales du mail si pas de nom", () => {
    render(<NavBar user={{ displayName: null, email: "jean@example.com" }} />);

    expect(screen.getByText("JE")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "jean@example.com" })).toBeInTheDocument();
  });

  it("ouvre un menu avec Mon compte et Se déconnecter", async () => {
    const user = userEvent.setup();
    render(<NavBar user={{ displayName: "Testeur", email: "test@example.com" }} />);

    await user.click(screen.getByRole("button", { name: "Testeur" }));

    expect(screen.getByRole("menuitem", { name: "Mon compte" })).toHaveAttribute(
      "href",
      "/account",
    );
    expect(
      screen.getByRole("menuitem", { name: "Se déconnecter" }),
    ).toBeInTheDocument();
  });

  it("propose un lien vers la page Version dans le menu du compte", async () => {
    const user = userEvent.setup();
    render(<NavBar user={{ displayName: "Testeur", email: "test@example.com" }} />);

    await user.click(screen.getByRole("button", { name: "Testeur" }));

    expect(screen.getByRole("menuitem", { name: "Version" })).toHaveAttribute(
      "href",
      "/version",
    );
  });

  it("affiche le numéro de version entre parenthèses à côté du lien Version", async () => {
    const user = userEvent.setup();
    render(
      <NavBar user={{ displayName: "Testeur", email: "test@example.com" }} version="0.0.16" />,
    );

    await user.click(screen.getByRole("button", { name: "Testeur" }));

    expect(screen.getByRole("menuitem", { name: /Version/ })).toHaveTextContent("Version(0.0.16)");
  });

  it("ferme le menu en cliquant sur Se déconnecter", async () => {
    const user = userEvent.setup();
    render(<NavBar user={{ displayName: "Testeur", email: "test@example.com" }} />);

    await user.click(screen.getByRole("button", { name: "Testeur" }));
    await user.click(screen.getByRole("menuitem", { name: "Se déconnecter" }));

    expect(mockFetch).toHaveBeenCalledWith("/api/v1/auth", { method: "DELETE" });
    expect(screen.queryByRole("menuitem", { name: "Se déconnecter" })).not.toBeInTheDocument();
  });

  it("orne la marque d'une pousse décorative ignorée par les lecteurs d'écran", () => {
    render(<NavBar user={{ displayName: "Testeur", email: "test@example.com" }} />);

    const brand = screen.getByRole("link", { name: "Racines" });
    const sprout = brand.querySelector("svg.nav-brand-sprout");
    expect(sprout).not.toBeNull();
    expect(sprout).toHaveAttribute("aria-hidden", "true");
  });
});
describe("NavBar — sans notifications", () => {
  it("n'affiche ni cloche de notification ni lien vers l'activité", () => {
    mockFetch.mockClear();
    render(<NavBar user={{ displayName: "Testeur", email: "test@example.com" }} />);

    expect(screen.queryByTitle("Notifications")).not.toBeInTheDocument();
    expect(document.querySelector('a[href="/activity"]')).toBeNull();
    expect(mockFetch).not.toHaveBeenCalledWith("/api/v1/notifications/count");
  });

  it("compose le titre avec une capitale calligraphique tout en gardant le nom accessible", () => {
    render(<NavBar user={{ displayName: "Testeur", email: "test@example.com" }} />);

    expect(document.querySelector(".nav-brand-initial")).toHaveTextContent("R");
    expect(screen.getByRole("link", { name: "Racines" })).toBeInTheDocument();
  });
});
