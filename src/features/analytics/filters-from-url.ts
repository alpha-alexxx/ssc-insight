import { filtersSchema, type Filters } from "@/features/attempts/domain";

export function filtersFrom(url: string): Filters {
  return filtersSchema.parse(Object.fromEntries(new URL(url).searchParams.entries()));
}
