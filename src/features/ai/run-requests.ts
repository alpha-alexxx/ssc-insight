import { z } from "zod";
import { AI_VIEWS } from "@/features/ai/client-types";

export const MAX_CHAT_IMAGES = 4;
export const MAX_CHAT_IMAGE_CHARS = 3_500_000;
export const MAX_CHAT_HISTORY_CHARS = 48_000;
export const IMAGE_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** Request contract for background Chat runs. */
export const chatRunRequestSchema = z
  .object({
    messages: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().trim().min(1).max(4_000),
        }),
      )
      .min(1)
      .max(16),
    images: z
      .array(z.string().regex(IMAGE_DATA_URL, "Send a PNG, JPEG, or WebP image."))
      .max(2)
      .optional(),
    imageIds: z.array(z.uuid()).max(MAX_CHAT_IMAGES).optional(),
    documentIds: z.array(z.uuid()).max(2).optional(),
    context: z
      .object({
        view: z.enum(AI_VIEWS),
        date: z.iso.date().optional(),
      })
      .optional(),
    /** Opaque device-local identifiers used only to restore the installed
     * chat transcript after a reload; never used for ownership. */
    conversationKey: z.string().max(80).optional(),
    assistantMessageKey: z.string().max(80).optional(),
  })
  .refine((body) => (body.documentIds?.length ?? 0) <= 2, {
    message: "Attach up to two documents in one message.",
  })
  .refine((body) => body.messages.at(-1)?.role === "user", {
    message: "The last message must be from you.",
  });

export type ChatRunRequest = z.infer<typeof chatRunRequestSchema>;

export const extractRunRequestSchema = z
  .object({
    text: z.string(),
    images: z
      .array(z.string().regex(IMAGE_DATA_URL, "Send a PNG, JPEG, or WebP image."))
      .max(2)
      .optional(),
    imageIds: z.array(z.uuid()).max(MAX_CHAT_IMAGES).optional(),
    examId: z.string().min(1).max(40).optional(),
    tierId: z.string().min(1).max(40).optional(),
  })
  .refine(
    (body) =>
      body.text.trim().length > 0 ||
      (body.images?.length ?? 0) > 0 ||
      (body.imageIds?.length ?? 0) > 0,
    { message: "Paste a scorecard or attach a screenshot.", path: ["text"] },
  );

export type ExtractRunRequest = z.infer<typeof extractRunRequestSchema>;

export const todoRunRequestSchema = z
  .object({
    prompt: z.string().trim().min(1).max(20_000),
    date: z.iso.date(),
    endDate: z.iso.date().optional(),
  })
  .refine((value) => !value.endDate || Boolean(value.date && value.endDate >= value.date), {
    message: "Choose a valid start and end date.",
  });

export type TodoRunRequest = z.infer<typeof todoRunRequestSchema>;
