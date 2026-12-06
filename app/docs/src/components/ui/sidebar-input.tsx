import type { ComponentProps, JSX } from "react";

import { cn } from "#docs/lib/utils.ts";
import { Input } from "./input.tsx";

export const SidebarInput = ({
  className,
  ...props
}: ComponentProps<typeof Input>): JSX.Element => (
  <Input data-sidebar="input" className={cn("h-8 bg-background", className)} {...props} />
);
