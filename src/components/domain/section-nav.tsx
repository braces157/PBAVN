import { TabLinks } from "@/components/ui/primitives";

const GROUPS = {
  events: [
    { href: "/tournaments", label: "Tournaments" },
    { href: "/schedule", label: "Calendar" },
  ],
  standings: [
    { href: "/rankings", label: "Rankings" },
    { href: "/records", label: "Stats" },
  ],
};

/** Links pages that share one item in the main menu. */
export function SectionNav({ group, active }: { group: keyof typeof GROUPS; active: string }) {
  return (
    <nav aria-label="Section" className="mb-3">
      <TabLinks active={active} items={GROUPS[group]} />
    </nav>
  );
}
