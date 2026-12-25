"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { UmbDirectoryFilters } from "./umb-directory-filters";
import { parseUrlParams, type DirectoryFilters, type UmbPlayerDirectoryTuple } from "./umb-directory-model";
import { UmbDirectoryTable } from "./umb-directory-table";
import { useUmbDirectoryState, type UmbDirectorySummary } from "./use-umb-directory-state";

export type { UmbPlayerDirectoryTuple } from "./umb-directory-model";

export function UmbPlayersDirectory({
  initialRows,
  summary,
}: {
  initialRows: UmbPlayerDirectoryTuple[];
  summary: UmbDirectorySummary;
}) {
  const state = useUmbDirectoryState(initialRows, summary);

  return (
    <Card className="overflow-hidden">
      {/* Reading the URL opts its subtree out of prerendering, so it sits apart from the table. */}
      <Suspense fallback={null}>
        <UrlFilters onChange={state.applyFilters} />
      </Suspense>
      <UmbDirectoryFilters {...state} />
      <UmbDirectoryTable {...state} />
    </Card>
  );
}

function UrlFilters({ onChange }: { onChange: (filters: DirectoryFilters) => void }) {
  const query = useSearchParams().toString();
  useEffect(() => {
    onChange(parseUrlParams(new URLSearchParams(query)));
  }, [query, onChange]);
  return null;
}
