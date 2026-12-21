"use client";

import { Card } from "@/components/ui/card";
import { UmbDirectoryFilters } from "./umb-directory-filters";
import type { UmbPlayerDirectoryTuple } from "./umb-directory-model";
import { UmbDirectoryTable } from "./umb-directory-table";
import { useUmbDirectoryState } from "./use-umb-directory-state";

export type { UmbPlayerDirectoryTuple } from "./umb-directory-model";

export function UmbPlayersDirectory({ rows }: { rows: UmbPlayerDirectoryTuple[] }) {
  const state = useUmbDirectoryState(rows);

  return (
    <Card className="overflow-hidden">
      <UmbDirectoryFilters {...state} />
      <UmbDirectoryTable {...state} />
    </Card>
  );
}
