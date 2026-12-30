import type { AiScreenContext, ChatMessage } from "@/features/ai/client-types";

type HistoryMessage = Pick<ChatMessage, "role" | "content">;

/** The request boundary keeps the three input channels independent. In
 * particular, a document id is not an image and needs no vision setting. */
export function chatRequestBody(input: {
  messages: HistoryMessage[];
  images?: string[];
  imageIds?: string[];
  documentIds?: string[];
  screen?: AiScreenContext | null;
  conversationKey?: string;
  assistantMessageKey?: string;
}) {
  return {
    messages: input.messages,
    ...(input.images?.length ? { images: input.images } : {}),
    ...(input.imageIds?.length ? { imageIds: input.imageIds } : {}),
    ...(input.documentIds?.length ? { documentIds: input.documentIds } : {}),
    ...(input.screen ? { context: input.screen } : {}),
    ...(input.conversationKey ? { conversationKey: input.conversationKey } : {}),
    ...(input.assistantMessageKey ? { assistantMessageKey: input.assistantMessageKey } : {}),
  };
}
