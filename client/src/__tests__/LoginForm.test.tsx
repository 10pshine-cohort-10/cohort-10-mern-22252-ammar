import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import "@testing-library/jest-dom";
import { LoginForm } from "../components/auth/LoginForm";

describe("LoginForm Component", () => {
  it("should render email, password input fields, and submit button", () => {
    const handleSubmit: ComponentProps<typeof LoginForm>["onSubmit"] = jest.fn();
    render(<LoginForm onSubmit={handleSubmit} />);

    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign in/i })).toBeInTheDocument();
  });

  it("should disable submit button when isLoading is true", () => {
    const handleSubmit: ComponentProps<typeof LoginForm>["onSubmit"] = jest.fn();
    render(<LoginForm onSubmit={handleSubmit} isLoading={true} />);

    const button = screen.getByRole("button", { name: /signing in\.\.\./i });
    expect(button).toBeDisabled();
  });
});
