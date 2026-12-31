"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/platform/http/browser-api-client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/toast-stack";

type KnowledgeSource = {
  id: string;
  kind: string;
  sourceId: string;
  title: string;
  status: string;
  errorCode: string | null;
  updatedAt: string;
  chunkCount: number;
};

type KnowledgeDocument = {
  id: string;
  name: string;
  kind: string;
  byteSize: number;
};

type KnowledgeResponse = {
  embedding: {
    configured: boolean;
    model: string | null;
    source: "user" | "env" | null;
    baseUrl?: string | null;
    inherited?: boolean;
    reason?: "missing-key" | "invalid-endpoint" | null;
  };
  sources: KnowledgeSource[];
  documents: KnowledgeDocument[];
};

function sizeLabel(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/** Opt-in knowledge sources for owner-scoped RAG. Only the owner's readable
 * cloud documents can be indexed; the built-in study plan is always searched
 * read-only without indexing user data. */
export function AiKnowledgePanel() {
  const [data, setData] = useState<KnowledgeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    return api<KnowledgeResponse>("/api/ai/knowledge")
      .then((next) => {
        setData(next);
        setFailed(false);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(body: Record<string, unknown>, key: string, success: string) {
    setBusy(key);
    try {
      await api("/api/ai/knowledge", { method: "POST", body: JSON.stringify(body) });
      toast.success(success);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update knowledge sources.");
    } finally {
      setBusy(null);
    }
  }

  const sourceFor = (fileId: string) =>
    data?.sources.find((source) => source.kind === "cloud_file" && source.sourceId === fileId);

  return (
    <section aria-label="AI knowledge" className="flex flex-col gap-4">
      <div>
        <h3 className="font-serif text-lg font-medium leading-tight text-foreground">
          Knowledge for Chat
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          Choose which cloud documents Chat may search. The built-in study plan is always included.
          Journal entries, notes, credentials, backups and trash are never indexed. Deleting or
          trashing a file removes it from Chat search.
        </p>
      </div>

      {loading ? (
        <p className="text-xs text-muted-foreground">Loading knowledge sources…</p>
      ) : failed || !data ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-destructive">
          <span>Could not load knowledge sources.</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {data.embedding.configured
              ? `Semantic search is on with ${data.embedding.model} (${data.embedding.source === "user" ? (data.embedding.inherited === false ? "your embedding provider" : "your chat provider") : "server embedding setting"}); lexical search still applies when needed.`
              : data.embedding.reason === "missing-key"
                ? "An embedding model is selected without an embedding API key, so knowledge search uses lexical matching. Add an embedding API key in AI provider settings (or use a keyless local endpoint)."
                : data.embedding.reason === "invalid-endpoint"
                  ? "The embedding endpoint could not be reached safely, so knowledge search uses lexical matching. Check the embedding base URL in AI provider settings."
                  : "No embedding model is configured, so knowledge search uses lexical matching. Add an embedding model in AI provider settings to enable semantic search."}
          </p>

          <div className="flex flex-col gap-2">
            <h4 className="text-sm font-medium text-foreground">Your cloud documents</h4>
            {data.documents.length === 0 ? (
              <p className="text-xs leading-relaxed text-muted-foreground">
                No readable cloud documents yet. Upload a PDF, DOCX, XLSX or text document to Cloud
                storage, then opt it in here.
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
                {data.documents.map((document) => {
                  const source = sourceFor(document.id);
                  const indexing = busy === `index:${document.id}`;
                  return (
                    <li
                      key={document.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-foreground">
                          {document.name}
                        </span>
                        <span className="text-muted-foreground">
                          {document.kind.toUpperCase()} · {sizeLabel(document.byteSize)}
                          {source
                            ? ` · ${source.status === "indexed" ? `${source.chunkCount} chunk${source.chunkCount === 1 ? "" : "s"} indexed` : source.status === "failed" ? `failed${source.errorCode ? ` (${source.errorCode})` : ""}` : source.status}`
                            : " · not shared"}
                        </span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        {source ? (
                          <Badge
                            tone={source.status === "indexed" ? "success" : "warning"}
                            size="sm"
                          >
                            {source.status}
                          </Badge>
                        ) : (
                          <Badge tone="neutral" size="sm">
                            Off
                          </Badge>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy !== null}
                          onClick={() =>
                            void act(
                              { action: "index", fileId: document.id },
                              `index:${document.id}`,
                              source ? "Knowledge re-indexed" : "Document indexed",
                            )
                          }
                        >
                          {indexing ? "Indexing…" : source ? "Re-index" : "Use in Chat"}
                        </Button>
                        {source ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={busy !== null}
                            onClick={() =>
                              void act(
                                { action: "forget", fileId: document.id },
                                `forget:${document.id}`,
                                "Removed from Chat knowledge",
                              )
                            }
                          >
                            Remove
                          </Button>
                        ) : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {data.sources.some(
            (source) => !data.documents.some((doc) => doc.id === source.sourceId),
          ) ? (
            <div className="flex flex-col gap-2">
              <h4 className="text-sm font-medium text-foreground">Other indexed sources</h4>
              <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
                {data.sources
                  .filter((source) => !data.documents.some((doc) => doc.id === source.sourceId))
                  .map((source) => (
                    <li
                      key={source.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                    >
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {source.title}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy !== null}
                        onClick={() =>
                          void act(
                            { action: "delete", id: source.id },
                            `delete:${source.id}`,
                            "Removed from Chat knowledge",
                          )
                        }
                      >
                        Remove
                      </Button>
                    </li>
                  ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
