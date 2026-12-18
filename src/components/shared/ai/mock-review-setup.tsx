"use client";

import { DatePicker } from "@/components/date-picker";
import { Input } from "@/components/input";
import { Select } from "@/components/select";
import type { AttemptInput } from "@/lib/domain";
import { MOCK_PLATFORMS, platformSelection } from "@/lib/mock-entry";
import type { MockFormDraft } from "@/lib/mock-form-draft";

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
    <div className="@container flex min-w-0 flex-wrap items-end gap-related">
      <DatePicker
        label="Date"
        value={value.date || null}
        onValueChange={(date) => set("date", date ?? "")}
        disabled={disabled}
        className="w-[10.5rem]"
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
        className="w-[10rem]"
      />
      {value.platformChoice === "other" ? (
        <Input
          label="Platform name"
          placeholder="Enter platform"
          value={value.platform}
          onValueChange={(platform) => set("platform", platform)}
          disabled={disabled}
          className="w-[10rem]"
        />
      ) : null}
      <Input
        label="Mock name"
        placeholder="Optional name"
        value={value.name}
        onValueChange={(name) => set("name", name)}
        disabled={disabled}
        maxLength={150}
        className="w-[11rem]"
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
        className="w-[8.5rem]"
      />
    </div>
  );
}
