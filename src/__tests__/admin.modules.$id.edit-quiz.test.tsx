import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: any) => ({
    ...opts,
    useParams: () => ({ id: "mod-1" }),
  }),
  Link: ({ children, to, params, ...rest }: any) =>
    React.createElement(
      "a",
      {
        href: typeof to === "string" ? to.replace("$id", params?.id).replace("$quizId", params?.quizId) : "#",
        onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
          event.preventDefault();
          window.history.pushState({}, "", event.currentTarget.href);
        },
        ...rest,
      },
      children,
    ),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
  Toaster: () => null,
}));

const tableData: Record<string, any> = {
  modules: { data: { name: "Sample Module", description: null }, error: null },
  videos: { data: [], error: null },
  video_language_sources: { data: [], error: null },
  module_faqs: { data: [], error: null },
  module_documents: { data: [], error: null },
  module_quizzes: {
    data: [
      {
        id: "quiz-1",
        title: "Sample Quiz",
        description: null,
        passing_score: 70,
        max_attempts: 2,
        order_index: 0,
      },
    ],
    error: null,
  },
};

function makeChain(table: string, single = false) {
  const handler: ProxyHandler<any> = {
    get(_t, prop: string) {
      if (prop === "then") {
        const entry = tableData[table] ?? { data: [], error: null };
        const result = single
          ? { data: Array.isArray(entry.data) ? entry.data[0] ?? null : entry.data, error: null }
          : { data: Array.isArray(entry.data) ? entry.data : [entry.data], error: null };
        const p = Promise.resolve(result);
        return p.then.bind(p);
      }
      if (prop === "single" || prop === "maybeSingle") {
        return () => makeChain(table, true);
      }
      return () => makeChain(table, single);
    },
  };
  return new Proxy(function () {}, handler);
}

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => makeChain(table),
    storage: { from: () => ({ createSignedUrl: vi.fn(), upload: vi.fn(), remove: vi.fn() }) },
    auth: { getUser: vi.fn(() => Promise.resolve({ data: { user: null } })) },
  },
}));

describe("Admin module detail - quiz Edit button", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/admin/modules/mod-1");
  });

  it("navigates to the quiz editor route with module id and quiz id", async () => {
    const mod = await import("@/routes/_authenticated/admin.modules.$id.index");
    const Component = (mod.Route as any).component as React.ComponentType;

    render(React.createElement(Component));

    const quizTitle = await screen.findByText("Sample Quiz");
    const quizCard = quizTitle.closest("div.flex") as HTMLElement;
    const editBtn = within(quizCard.parentElement as HTMLElement).getByRole("link", { name: /edit/i });
    expect(editBtn).toHaveAttribute("href", "/admin/modules/mod-1/quizzes/quiz-1");

    await userEvent.click(editBtn);

    await waitFor(() => {
      expect(window.location.pathname).toBe("/admin/modules/mod-1/quizzes/quiz-1");
    });
  });
});
