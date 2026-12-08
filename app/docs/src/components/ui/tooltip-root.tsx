import { Tooltip as TooltipPrimitive } from "radix-ui";
import type { ComponentProps, JSX } from "react";

export const Tooltip = (props: ComponentProps<typeof TooltipPrimitive.Root>): JSX.Element => (
  <TooltipPrimitive.Root data-slot="tooltip" {...props} />
);
