"use client";

import type { ComponentProps } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";
import SearchContents from "./search-dialog";

/** The dialog and its contents, kept out of the first load until someone opens search. */
export default function SearchModal({
  open,
  onOpenChange,
  onCloseAutoFocus,
  ...contents
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: ComponentProps<typeof DialogContent>["onCloseAutoFocus"];
} & ComponentProps<typeof SearchContents>) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="p-0"
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          onOpenChange(false);
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogTitle className="sr-only">Search PBA and UMB players and pages</DialogTitle>
        <DialogDescription className="sr-only">
          Type a PBA or UMB player name in English or Korean, or jump to a section.
        </DialogDescription>
        {open && <SearchContents {...contents} />}
      </DialogContent>
    </Dialog>
  );
}
