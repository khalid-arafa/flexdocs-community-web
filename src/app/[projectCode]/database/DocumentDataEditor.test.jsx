// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import DocumentDataEditor from "./DocumentDataEditor";

afterEach(cleanup);

const saveButton = () => screen.getByRole("button", { name: /save/i });

describe("DocumentDataEditor", () => {
  it("saves the existing fields unchanged", () => {
    const onSave = vi.fn();
    render(
      <DocumentDataEditor
        data={{ name: "Alice", active: true }}
        onSave={onSave}
      />,
    );
    fireEvent.click(saveButton());
    expect(onSave).toHaveBeenCalledWith({ name: "Alice", active: true });
  });

  it("preserves a value when its type changes", () => {
    const onSave = vi.fn();
    render(<DocumentDataEditor data={{ n: "123" }} onSave={onSave} />);

    const typeSelect = screen.getByRole("combobox");
    fireEvent.change(typeSelect, { target: { value: "number" } });
    expect(screen.getByPlaceholderText("0").value).toBe("123");

    fireEvent.click(saveButton());
    expect(onSave).toHaveBeenCalledWith({ n: 123 });
  });

  it("sends a Date as a $date marker", () => {
    const onSave = vi.fn();
    render(<DocumentDataEditor data={{ when: "" }} onSave={onSave} />);

    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "date" },
    });
    fireEvent.change(
      screen.getByPlaceholderText("2026-01-01T00:00:00.000Z"),
      { target: { value: "2026-02-03T04:05:06.000Z" } },
    );
    fireEvent.click(saveButton());
    expect(onSave).toHaveBeenCalledWith({
      when: { $date: "2026-02-03T04:05:06.000Z" },
    });
  });

  it("detects ISO date strings as dates and preserves them on save", () => {
    const onSave = vi.fn();
    render(
      <DocumentDataEditor
        data={{ when: "2026-02-03T04:05:06.000Z" }}
        onSave={onSave}
      />,
    );
    expect(screen.getByRole("combobox").value).toBe("date");
    fireEvent.click(saveButton());
    expect(onSave).toHaveBeenCalledWith({
      when: { $date: "2026-02-03T04:05:06.000Z" },
    });
  });

  it("detects ObjectId strings as ObjectIds and preserves them on save", () => {
    const onSave = vi.fn();
    const id = "507f1f77bcf86cd799439011";
    render(<DocumentDataEditor data={{ ownerId: id }} onSave={onSave} />);
    expect(screen.getByRole("combobox").value).toBe("objectId");
    fireEvent.click(saveButton());
    expect(onSave).toHaveBeenCalledWith({ ownerId: { $oid: id } });
  });

  it("rejects dangerous field names", () => {
    const onSave = vi.fn();
    render(<DocumentDataEditor data={{}} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: /add field/i }));
    fireEvent.change(screen.getByPlaceholderText("field name"), {
      target: { value: "__proto__" },
    });
    fireEvent.change(screen.getByPlaceholderText("value"), {
      target: { value: "x" },
    });
    fireEvent.click(saveButton());
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/not allowed/i)).toBeTruthy();
  });

  it("edits and saves valid JSON, preserving a custom _id", () => {
    const onSave = vi.fn();
    render(<DocumentDataEditor data={{ a: 1 }} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "JSON" }));

    const textarea = document.querySelector("textarea");
    fireEvent.change(textarea, {
      target: { value: '{"_id":"507f1f77bcf86cd799439011","a":2}' },
    });
    fireEvent.click(saveButton());
    expect(onSave).toHaveBeenCalledWith({
      _id: "507f1f77bcf86cd799439011",
      a: 2,
    });
  });

  it("blocks saving invalid JSON", () => {
    const onSave = vi.fn();
    render(<DocumentDataEditor data={{ a: 1 }} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "JSON" }));

    const textarea = document.querySelector("textarea");
    fireEvent.change(textarea, { target: { value: "{ not json" } });
    expect(screen.getByRole("button", { name: /save/i }).disabled).toBe(true);
    fireEvent.click(saveButton());
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("DocumentDataEditor JSON fields", () => {
  it("shows a per-field error for invalid object JSON and blocks save", () => {
    const onSave = vi.fn();
    render(<DocumentDataEditor data={{}} onSave={onSave} />);

    fireEvent.click(screen.getByRole("button", { name: /add field/i }));
    fireEvent.change(screen.getByPlaceholderText("field name"), {
      target: { value: "config" },
    });
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "object" },
    });

    const jsonField = screen.getByPlaceholderText("{}");
    fireEvent.change(jsonField, { target: { value: "{bad" } });
    fireEvent.blur(jsonField);

    expect(screen.getByText(/"config" is not valid JSON/)).toBeTruthy();
    expect(saveButton().disabled).toBe(true);

    fireEvent.click(saveButton());
    expect(onSave).not.toHaveBeenCalled();
  });
});
