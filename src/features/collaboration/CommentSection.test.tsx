import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CommentSection } from "./CommentSection";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

describe("CommentSection", () => {
  beforeEach(() => {
    refresh.mockClear();
    vi.unstubAllGlobals();
  });

  it("affiche les commentaires existants", () => {
    render(
      <CommentSection
        treeId="t1"
        objectType="PERSON"
        objectId="p1"
        items={[{ id: "c1", body: "À vérifier", author: "Jean", createdAt: "" }]}
      />,
    );

    expect(screen.getByText("À vérifier")).toBeInTheDocument();
    expect(screen.getByText(/par Jean/)).toBeInTheDocument();
  });

  it("ajoute un commentaire via l'API", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<CommentSection treeId="t1" objectType="PERSON" objectId="p1" items={[]} />);

    await user.type(
      screen.getByLabelText("Ajouter un commentaire"),
      "Source à vérifier",
    );
    await user.click(screen.getByRole("button", { name: "Commenter" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/comments",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          treeId: "t1",
          objectType: "PERSON",
          objectId: "p1",
          body: "Source à vérifier",
        }),
      }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });
});