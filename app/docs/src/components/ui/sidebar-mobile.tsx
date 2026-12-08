import { useCallback } from "react";
import type { CSSProperties, JSX, ReactNode } from "react";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "./sheet.tsx";
import { useSidebar } from "./sidebar-context.ts";

const mobileWidth: CSSProperties & { "--sidebar-width": string } = {
  "--sidebar-width": "19rem",
};

const renderSheetHeader = (): JSX.Element => (
  <SheetHeader className="sr-only">
    <SheetTitle>Documentation navigation</SheetTitle>
    <SheetDescription>Browse Effront documentation.</SheetDescription>
  </SheetHeader>
);

const renderMobileContent = (children: ReactNode): JSX.Element => (
  <div className="flex h-full w-full flex-col">{children}</div>
);

export const SidebarMobile = ({
  children,
  side,
}: Readonly<{ children: ReactNode; side: "left" | "right" }>): JSX.Element => {
  const { openMobile, setOpenMobile, triggerRef } = useSidebar();
  const focusTrigger = useCallback(
    (event: Event) => {
      event.preventDefault();
      triggerRef.current?.focus();
    },
    [triggerRef],
  );
  return (
    <Sheet open={openMobile} onOpenChange={setOpenMobile}>
      <SheetContent
        data-sidebar="sidebar"
        data-mobile="true"
        side={side}
        onCloseAutoFocus={focusTrigger}
        className="w-(--sidebar-width) bg-sidebar p-0 text-sidebar-foreground"
        style={mobileWidth}
      >
        {renderSheetHeader()}
        {renderMobileContent(children)}
      </SheetContent>
    </Sheet>
  );
};
