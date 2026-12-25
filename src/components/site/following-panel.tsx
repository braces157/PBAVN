"use client";

import { useRef, type ReactNode, type RefObject } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";

/**
 * The floating panel behind the Following button, loaded on first use. It is anchored to
 * the header's own button so that button never remounts, and so handles here what
 * a popover trigger would: toggling and returning focus.
 */
export default function FollowingPanel({
  anchor,
  open,
  onOpenChange,
  children,
}: {
  anchor: RefObject<HTMLButtonElement>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const leftForElsewhere = useRef(false);
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        className="p-0"
        align="end"
        onInteractOutside={(event) => {
          if (anchor.current?.contains(event.target as Node)) event.preventDefault();
          else leftForElsewhere.current = true;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!leftForElsewhere.current) anchor.current?.focus();
          leftForElsewhere.current = false;
        }}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
