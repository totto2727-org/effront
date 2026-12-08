import { Tooltip as TooltipPrimitive } from "radix-ui";
import type { ComponentProps, JSX } from "react";

export const TooltipTrigger = (
  props: ComponentProps<typeof TooltipPrimitive.Trigger>,
): JSX.Element => <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
