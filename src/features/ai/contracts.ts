import { z } from "zod";

/**
 * Client-safe form contract for the AI provider settings.
 *
 * Mirrors `PUT /api/ai/settings`. The API key stays write-only, and protocol
 * and auth unions are mirrored here so browser code never imports the
 * server-only provider modules.
 */
export const aiSettingsSchema = z.object({
  provider: z.string().min(1),
  protocol: z.enum(["openai-responses", "openai-chat", "openai-completions", "anthropic-messages"]),
  authMode: z.enum(["bearer", "anthropic-key", "none"]),
  baseUrl: z
    .string()
    .trim()
    .min(1, "A base URL is required.")
    .refine((value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    }, "Enter a valid http(s) URL."),
  generationPath: z.string(),
  model: z.string().trim().min(1, "Choose or enter a model ID."),
  embeddingModel: z.string().trim().max(120),
  embeddingBaseUrl: z
    .string()
    .trim()
    .max(300)
    .refine((value) => {
      if (!value) return true;
      try {
        const parsed = new URL(value);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    }, "Enter a valid http(s) URL for the embedding endpoint."),
  embeddingApiKey: z.string(),
  embeddingAllowPrivate: z.boolean(),
  apiKey: z.string(),
  jsonMode: z.boolean(),
  allowPrivate: z.boolean(),
  thinking: z.enum(["default", "off", "low", "medium", "high"]),
  historyTurns: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === "" ||
        (Number.isInteger(Number(value)) && Number(value) >= 2 && Number(value) <= 16),
      "Enter 2–16, or leave blank for the default.",
    ),
  visionEnabled: z.boolean(),
});

export type AiSettingsValues = z.infer<typeof aiSettingsSchema>;
