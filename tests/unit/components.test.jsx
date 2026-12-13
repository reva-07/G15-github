import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import InputField from "../../src/components/InputField";
import Button from "../../src/components/Button";
import SearchBar from "../../src/components/SearchBar";
import DocumentCard from "../../src/components/DocumentCard";
import { renderWithRouter, createMockDoc } from "../testUtils";

const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => {
  const actual = jest.requireActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe("Reusable UI Components", () => {
  describe("InputField", () => {
    it("renders label, required indicator, helper text, and controlled value", async () => {
      const user = userEvent.setup();
      const handleChange = jest.fn();

      renderWithRouter(
        <InputField
          id="email-field"
          label="Email"
          value="a@b.com"
          onChange={handleChange}
          helperText="Use your college email"
          required
        />
      );

      const input = screen.getByLabelText(/Email/i);
      expect(input).toHaveValue("a@b.com");
      expect(input).toHaveAttribute("aria-invalid", "false");
      expect(screen.getByText("Use your college email")).toBeInTheDocument();

      await user.type(input, "m");
      expect(handleChange).toHaveBeenCalledTimes(1);
    });

    it("displays validation error with alert role and aria-invalid", () => {
      renderWithRouter(
        <InputField
          id="password-field"
          label="Password"
          value=""
          onChange={jest.fn()}
          error="Password is required."
          helperText="At least 6 characters"
        />
      );

      const input = screen.getByLabelText("Password");
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByRole("alert")).toHaveTextContent("Password is required.");
      expect(screen.queryByText("At least 6 characters")).not.toBeInTheDocument();
    });
  });

  describe("Button", () => {
    it("applies variant styling and fires click handler", async () => {
      const user = userEvent.setup();
      const onClick = jest.fn();

      renderWithRouter(
        <Button variant="clay" onClick={onClick}>
          Save Document
        </Button>
      );

      const btn = screen.getByRole("button", { name: "Save Document" });
      expect(btn).toHaveClass("btn-clay");
      expect(btn).toHaveAttribute("type", "button");

      await user.click(btn);
      expect(onClick).toHaveBeenCalledTimes(1);
    });
  });

  describe("SearchBar", () => {
    it("updates search query and clears input via clear button", async () => {
      const user = userEvent.setup();
      const onChange = jest.fn();

      const { rerender } = renderWithRouter(
        <SearchBar value="" onChange={onChange} />
      );

      const input = screen.getByRole("searchbox", { name: "Search documents" });
      expect(screen.queryByRole("button", { name: "Clear search input" })).not.toBeInTheDocument();

      await user.type(input, "notes");
      expect(onChange).toHaveBeenCalledTimes(5);

      rerender(<SearchBar value="notes" onChange={onChange} />);
      const clearBtn = screen.getByRole("button", { name: "Clear search input" });
      await user.click(clearBtn);
      expect(onChange).toHaveBeenCalledWith("");
    });
  });

  describe("DocumentCard", () => {
    it("renders document details, handles star/delete/open actions", async () => {
      const user = userEvent.setup();
      const doc = createMockDoc({ id: "doc_42", title: "DBMS Notes" });
      const onDelete = jest.fn();
      const onToggleStar = jest.fn();

      renderWithRouter(
        <DocumentCard
          document={doc}
          onDelete={onDelete}
          onToggleStar={onToggleStar}
        />
      );

      expect(screen.getByRole("heading", { name: "DBMS Notes" })).toBeInTheDocument();
      expect(screen.getByText("Hello world from Google Docs Lite")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Star document" }));
      expect(onToggleStar).toHaveBeenCalledWith("doc_42", true);

      await user.click(screen.getByRole("button", { name: "Move DBMS Notes to trash" }));
      expect(onDelete).toHaveBeenCalledWith("doc_42", false);

      await user.click(screen.getByRole("button", { name: "Open DBMS Notes" }));
      expect(mockNavigate).toHaveBeenCalledWith("/documents/doc_42");
    });

    it("renders Restore and Delete Permanently actions in trash view without navigating on click", async () => {
      const user = userEvent.setup();
      const doc = createMockDoc({ id: "doc_99", title: "Old Draft", is_trashed: true });
      const onRestore = jest.fn();
      const onDelete = jest.fn();

      renderWithRouter(
        <DocumentCard
          document={doc}
          isTrashView={true}
          onRestore={onRestore}
          onDelete={onDelete}
        />
      );

      await user.click(screen.getByRole("button", { name: "Trashed document Old Draft" }));
      expect(mockNavigate).not.toHaveBeenCalled();

      await user.click(screen.getByRole("button", { name: "Restore Old Draft" }));
      expect(onRestore).toHaveBeenCalledWith("doc_99");

      await user.click(screen.getByRole("button", { name: "Delete permanently Old Draft" }));
      expect(onDelete).toHaveBeenCalledWith("doc_99", true);
    });
  });
});
