// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToolInvocationCard, extractTodoReviewSuggestions } from "./tool-invocation-card";

afterEach(cleanup);

describe("ToolInvocationCard", () => {
  it("renders running and failed read-only tool states with safe detail", () => {
    const { rerender } = render(
      <ToolInvocationCard call={{ id: "1", name: "calculateForecast", status: "running" }} live />,
    );
    expect(screen.getByRole("region", { name: "Tool: Next-mock forecast" })).toBeInTheDocument();
    expect(screen.getByText("Running")).toBeInTheDocument();

    rerender(
      <ToolInvocationCard
        call={{
          id: "1",
          name: "getRecentFullMocks",
          status: "error",
          message: "The tool could not complete.",
        }}
        live={false}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("The tool could not complete.");
    expect(screen.getByText("Failed")).toBeInTheDocument();
  });

  it("extracts bounded todo review proposals and calls the review callback only when clicked", () => {
    const onReviewTodos = vi.fn();
    const output = {
      kind: "todo-review-proposal",
      needsUserReview: true,
      created: false,
      suggestions: [
        { title: " Quant drill ", notes: "Practice", priority: "high" },
        { title: "", notes: "ignored", priority: "low" },
        { title: "Review errors", notes: "", priority: "weird" },
      ],
    };
    expect(extractTodoReviewSuggestions(output)).toEqual([
      { title: "Quant drill", notes: "Practice", priority: "high" },
      { title: "Review errors", notes: "", priority: "normal" },
    ]);
    render(
      <ToolInvocationCard
        call={{ id: "call-2", name: "proposeTodoReview", status: "done", output }}
        live={false}
        onReviewTodos={onReviewTodos}
      />,
    );
    expect(onReviewTodos).not.toHaveBeenCalled();
    expect(screen.getByText("Quant drill")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Review in Plan Todo" }));
    expect(onReviewTodos).toHaveBeenCalledWith([
      { title: "Quant drill", notes: "Practice", priority: "high" },
      { title: "Review errors", notes: "", priority: "normal" },
    ]);
  });
});
