"use client";

import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { AttemptInput } from "@/features/attempts/domain";
import type { ExtractionDraft } from "@/features/ai/extraction";
import { MOCK_PLATFORMS, platformSelection } from "@/platform/mock-entry";
import type { MockFormDraft } from "@/platform/mock-form-draft";

export type MockReviewSetup = {
  name: string;
  platform: string;
  platformChoice: string;
  date: string;
  type: AttemptInput["type"];
  examId: string;
  tierId: string;
};

export function defaultMockReviewSetup(
  scope: { examId: string; tierId: string },
  date: string,
): MockReviewSetup {
  return {
    name: "",
    platform: "",
    platformChoice: "",
    date,
    type: "full",
    examId: scope.examId,
    tierId: scope.tierId,
  };
}

export function mockReviewSetupFromDraft(
  draft: MockFormDraft,
  fallback: MockReviewSetup,
): MockReviewSetup {
  const platform = draft.values.platform;
  return {
    name: draft.values.name,
    platform,
    platformChoice: draft.platformChoice || platformSelection(platform),
    date: draft.date || fallback.date,
    type: draft.values.type,
    examId: draft.values.examId || fallback.examId,
    tierId: draft.values.tierId || fallback.tierId,
  };
}

function cleanText(value: string | null | undefined) {
  const next = value?.trim();
  return next ? next : null;
}

/** AI values lead; saved setup and active scope only fill fields the model left empty. */
export function applyMockSetup(
  draft: ExtractionDraft,
  setup: MockReviewSetup | undefined,
): ExtractionDraft {
  if (!setup) return draft;
  return {
    ...draft,
    name: cleanText(draft.name) ?? cleanText(setup.name),
    platform: cleanText(draft.platform) ?? cleanText(setup.platform),
    date: cleanText(draft.date) ?? cleanText(setup.date),
    type: draft.type ?? setup.type,
  };
}

export function MockReviewSetupFields({
  value,
  onChange,
  disabled,
}: {
  value: MockReviewSetup;
  onChange: (next: MockReviewSetup) => void;
  disabled?: boolean;
}) {
  const set = <K extends keyof MockReviewSetup>(key: K, next: MockReviewSetup[K]) =>
    onChange({ ...value, [key]: next });

  return (
    <div className="grid min-w-0 grid-cols-2 gap-related max-sm:grid-cols-1">
      <DatePicker
        label="Date"
        value={value.date || null}
        onValueChange={(date) => set("date", date ?? "")}
        disabled={disabled}
        className="min-w-0"
      />
      <Select
        label="Platform"
        placeholder="Select"
        value={value.platformChoice || null}
        options={[
          ...MOCK_PLATFORMS.map((platform) => ({ value: platform, label: platform })),
          { value: "other", label: "Others" },
        ]}
        onValueChange={(choice) => {
          onChange({
            ...value,
            platformChoice: choice,
            platform: choice === "other" ? value.platform : choice,
          });
        }}
        disabled={disabled}
        className="min-w-0"
      />
      {value.platformChoice === "other" ? (
        <Input
          label="Platform name"
          placeholder="Enter platform"
          value={value.platform}
          onValueChange={(platform) => set("platform", platform)}
          disabled={disabled}
          className="min-w-0"
        />
      ) : null}
      <Input
        label="Mock name"
        placeholder="Optional name"
        value={value.name}
        onValueChange={(name) => set("name", name)}
        disabled={disabled}
        maxLength={150}
        className="min-w-0"
      />
      <Select
        label="Type"
        value={value.type}
        options={[
          { value: "full", label: "Full mock" },
          { value: "subject", label: "Subject" },
          { value: "sectional", label: "Sectional" },
        ]}
        onValueChange={(type) => set("type", type as AttemptInput["type"])}
        disabled={disabled}
        className="min-w-0"
      />
    </div>
  );
}
