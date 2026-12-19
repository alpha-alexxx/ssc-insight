"use client";
import { useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { SearchInput } from "@/components/ui/search-input";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { istDateKey } from "@/platform/format";
import { CLOUD_KIND_LABELS } from "@/features/storage/file-view";
import { FolderSection } from "@/features/storage/client/folder-section";
import { StorageRecent } from "./storage-recent";

const types = [
  { value: "all", label: "All types" },
  ...Object.entries(CLOUD_KIND_LABELS).map(([value, label]) => ({ value, label })),
];
export function StoragePanel({
  folders,
  recent,
  onCreate,
  onUpload,
  onRefresh,
}: {
  folders: ComponentProps<typeof FolderSection>;
  recent: ComponentProps<typeof StorageRecent>;
  onCreate: () => void;
  onUpload: () => void;
  onRefresh: () => void;
}) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const [calendar, setCalendar] = useState(false);
  const [kind, setKind] = useState("all");
  const matches = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase());
  const shown = folders.folders.filter((node) => matches(node.name));
  const files = recent.files.filter(
    (file) =>
      matches(file.name) &&
      (!date || istDateKey(file.createdAt) === date) &&
      (kind === "all" || file.kind === kind),
  );
  const reset = () => {
    setDate(null);
    setQuery("");
    setKind("all");
    setSearch(false);
    setCalendar(false);
  };
  return (
    <div className="space-y-5">
      <div className="hidden items-center justify-between xl:flex">
        <h2 className="text-lg font-semibold">Files</h2>
        <DropdownMenu
          align="end"
          trigger={
            <Button variant="ghost" size="icon" aria-label="Library options">
              <Icon name="more" size={16} />
            </Button>
          }
          items={[
            { id: "refresh", label: "Refresh library", onSelect: onRefresh },
            { id: "reset", label: "Reset panel filters", onSelect: reset },
          ]}
        />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="mr-auto min-w-0 max-xl:basis-full">
          <Combobox
            variant="pill"
            className={kind === "all" ? "bg-card rounded-full" : "bg-primary/15 rounded-full"}
            label="Recent file type"
            searchPlaceholder="Search file types"
            width={224}
            options={types}
            value={types.find((option) => option.value === kind)}
            onValueChange={(option) => setKind(option?.value ?? "all")}
          />
        </div>
        <Button
          variant={calendar || date ? "primary" : "outline"}
          size="icon"
          aria-label="Filter recent files by date"
          title="Filter recent files by date"
          aria-expanded={calendar}
          onClick={() => {
            setCalendar(!calendar);
            setDate(null);
          }}
        >
          <Icon name="calendar" size={15} />
        </Button>
        <Button
          variant={search ? "primary" : "outline"}
          size="icon"
          aria-label="Search shortcuts and recent files"
          title="Search shortcuts and recent files"
          aria-expanded={search}
          onClick={() => {
            setQuery("");
            setSearch(!search);
          }}
        >
          <Icon name="search" size={15} />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="New folder at library root"
          title="New folder at library root"
          onClick={onCreate}
        >
          <Icon name="folder" size={15} />
        </Button>
        <Button
          size="icon"
          aria-label="Upload to library root"
          title="Upload to library root"
          onClick={onUpload}
        >
          <Icon name="plus" size={15} />
        </Button>
      </div>
      {search && (
        <SearchInput
          autoFocus
          shortcut={null}
          placeholder="Search this panel"
          aria-label="Search this panel"
          value={query}
          onValueChange={setQuery}
        />
      )}
      {calendar && <DatePicker label="Date added" value={date} onValueChange={setDate} />}
      {shown.length > 0 && <FolderSection {...folders} folders={shown} compact />}
      {files.length ? (
        <StorageRecent {...recent} panel files={files} />
      ) : (
        <p className="text-xs text-muted-foreground">
          {query || date || kind !== "all"
            ? "No matching recent files."
            : "Your latest uploads will appear here."}
        </p>
      )}
    </div>
  );
}
