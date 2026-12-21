import { FilterRow, PageHeader } from "@/components/domain/filter-bar";
import { ComparePicker } from "@/components/domain/compare-picker";
import { ShareButton } from "@/components/ui/share-button";
import type { CompareModel } from "./compare-model";

export function CompareHeader({ model }: { model: CompareModel }) {
  const { params, q1, q2, seasons, seasonParam, isSamePlayer, playerA, playerB, failures } = model;
  return (
    <PageHeader
      failures={failures}
      eyebrow="Comparison"
      title="Head-to-Head"
      description="Compare career averages, season statistics, and direct head-to-head records."
    >
      <div className="flex flex-col gap-2.5">
        <ComparePicker
          initialA={{ code: playerA?.code ?? "", label: playerA ? playerA.name : q1 }}
          initialB={{
            code: isSamePlayer ? "" : (playerB?.code ?? ""),
            label: isSamePlayer ? "" : playerB ? playerB.name : q2,
          }}
          seasonParam={params.season ? seasonParam : undefined}
        />

        {(playerA || playerB) && seasons.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <FilterRow
              label="Season"
              basePath="/compare"
              paramKey="season"
              active={seasonParam}
              params={{
                a: playerA?.code ?? params.a,
                b: isSamePlayer ? undefined : (playerB?.code ?? params.b),
                q1: !playerA && q1 ? q1 : undefined,
                q2: !isSamePlayer && !playerB && q2 ? q2 : undefined,
              }}
              options={[
                { value: "all", label: "All-Time" },
                ...seasons.map((s) => ({ value: s.SeasonCode, label: s.SeasonTitle || s.SeasonCode })),
              ]}
            />
            {playerA && playerB && (
              <ShareButton
                title={`${playerA.name} vs ${playerB.name} — PBA Head-to-Head`}
                text={`Compare ${playerA.name} vs ${playerB.name} on PBA Hub`}
              />
            )}
          </div>
        )}
      </div>
    </PageHeader>
  );
}
