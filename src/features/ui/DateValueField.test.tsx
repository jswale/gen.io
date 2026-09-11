import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DateValueField } from "./DateValueField";
import { messages } from "@/i18n/messages";

function Wrapper({ initialValue = "" }) {
  return (
    <DateValueField
      id="test-date"
      label="Date"
      value={initialValue}
      onChange={vi.fn()}
    />
  );
}

describe("DateValueField", () => {
  it("affiche le label et le placeholder flexible", () => {
    render(<Wrapper />);

    expect(screen.getByLabelText("Date")).toBeInTheDocument();
    expect(screen.getByPlaceholderText(messages.events.datePlaceholder)).toBeInTheDocument();
    expect(screen.getByText(messages.events.dateHint)).toBeInTheDocument();
  });

  it("n'affiche pas d'erreur tant que le champ est vide", () => {
    render(<Wrapper />);
    expect(screen.queryByText(messages.events.dateInvalid)).not.toBeInTheDocument();
  });

  it("affiche une erreur pour une date invalide", () => {
    render(<Wrapper initialValue="31/02/1928" />);
    expect(screen.getByText(messages.events.dateInvalid)).toBeInTheDocument();
  });

  it("n'affiche pas d'erreur pour une année, un mois/année ou une date complète valides", () => {
    const { rerender } = render(<Wrapper initialValue="1928" />);
    expect(screen.queryByText(messages.events.dateInvalid)).not.toBeInTheDocument();

    rerender(<Wrapper initialValue="05/1928" />);
    expect(screen.queryByText(messages.events.dateInvalid)).not.toBeInTheDocument();

    rerender(<Wrapper initialValue="05/03/1928" />);
    expect(screen.queryByText(messages.events.dateInvalid)).not.toBeInTheDocument();
  });

  it("notifie onChange", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();

    render(
      <DateValueField id="test-date" label="Date" value="" onChange={onChange} />,
    );

    await user.type(screen.getByLabelText("Date"), "1928");
    expect(onChange).toHaveBeenCalled();
  });
});
