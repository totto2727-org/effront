import type { ComponentProps, JSX } from "react";

import { cn } from "#docs/lib/utils.ts";

export const SidebarMenu = ({ className, ...props }: ComponentProps<"ul">): JSX.Element => (
  <ul
    data-sidebar="menu"
    data-slot="sidebar-menu"
    className={cn("flex min-w-0 flex-col gap-0.5", className)}
    {...props}
  />
);
