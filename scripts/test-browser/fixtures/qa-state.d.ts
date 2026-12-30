import type { MockAnalysisRun, TodoToolRun } from "./tool-boundaries";

export declare global {
  interface Window {
    qaState: {
      chatSends: { value: string; screen: unknown; imageCount: number }[];
      chatStops: number;
      todoRun: Pick<TodoToolRun, "prompt" | "date" | "endDate"> | null;
      todoSuggestions: string[] | null;
      analysisRun: Pick<MockAnalysisRun, "prompt" | "window"> | null;
      analysisStarts: number;
      analysisAborts: number;
      analysisReviews: number;
      toolStarts: number;
      toolAborts: number;
      toolDirty: boolean;
      generationTarget: number;
      blockedRequests: string[];
      lastCompositionKey?: { key: string; isComposing: boolean } | null;
      imeEvents?: Array<Record<string, unknown>>;
      draftEvents?: Array<Record<string, unknown>>;
      resetQa?: () => void;
      setChat?: (update: {
        streaming?: boolean;
        phase?: "ready" | "connecting" | "streaming";
        error?: string;
        errorCode?: string | null;
      }) => void;
    };
  }
}
