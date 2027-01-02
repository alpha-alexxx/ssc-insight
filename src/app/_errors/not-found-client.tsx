"use client";

import { useState } from "react";
import { NotFound, type NotFoundResult } from "./not-found/not-found-view";
import type { SearchResponse } from "@/platform/search";

const PUBLIC_LINKS: NotFoundResult[] = [
  { title: "Home", href: "/", hint: "Explore the overview and interactive demo" },
  { title: "Sign in", href: "/sign-in", hint: "Open your private workspace" },
  { title: "Get started free", href: "/sign-up", hint: "Create a private account" },
];

const WORKSPACE_LINKS: NotFoundResult[] = [
  { title: "Dashboard", href: "/dashboard", hint: "Your week at a glance" },
  { title: "Mock history", href: "/history", hint: "Every logged mock" },
  { title: "Performance", href: "/performance", hint: "Trends and findings" },
  { title: "Calendar", href: "/calendar", hint: "The study plan" },
  { title: "My tasks", href: "/my-tasks", hint: "Personal tasks and groups" },
  { title: "Ask AI", href: "/ask", hint: "Your coach and report assistant" },
  { title: "Settings", href: "/settings", hint: "Exams, targets and backup" },
];

/**
 * The client half of the app 404: Hairline's NotFound (Fetch the puppy +
 * popular links) wired to /api/search only when the visitor is signed in.
 * Anonymous visitors see public-safe links without calling an authenticated
 * endpoint; if a signed-in session expires mid-page (401), the view degrades
 * cleanly to public navigation instead of showing a search failure.
 */
export function NotFoundClient({ authenticated = false }: { authenticated?: boolean }) {
  const [signedIn, setSignedIn] = useState(authenticated);

  const search = async (query: string, signal: AbortSignal): Promise<NotFoundResult[]> => {
    // The API answers nothing under its minimum query length; keep it a
    // "no results" instead of a failed search.
    if (query.trim().length < 2) return [];
    const params = new URLSearchParams({ q: query, limit: "8" });
    const response = await fetch(`/api/search?${params}`, { signal });
    if (response.status === 401) {
      setSignedIn(false);
      return [];
    }
    if (!response.ok) throw new Error("Search could not load.");
    const data: SearchResponse = await response.json();
    const results: NotFoundResult[] = [];
    for (const item of data.results.attempts?.items ?? []) {
      results.push({
        title: item.title,
        href: `/history?search=${encodeURIComponent(item.title)}`,
        hint: item.subtitle,
      });
    }
    for (const item of data.results.tasks?.items ?? []) {
      results.push({ title: item.title, href: "/my-tasks", hint: item.subtitle });
    }
    for (const item of data.results.groups?.items ?? []) {
      results.push({ title: item.title, href: "/my-tasks", hint: item.subtitle });
    }
    for (const item of data.results.plan?.items ?? []) {
      results.push({
        title: item.title,
        href: item.date ? `/plan/${item.date}` : "/plan",
        hint: item.subtitle,
      });
    }
    return results;
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-5 py-16 text-foreground">
      <NotFound
        search={signedIn ? search : undefined}
        homeHref={signedIn ? "/dashboard" : "/"}
        links={signedIn ? WORKSPACE_LINKS : PUBLIC_LINKS}
      />
    </main>
  );
}
