import { Dialog as SheetPrimitive } from "radix-ui";
import type { ComponentProps, JSX } from "react";

export const SheetDescription = (
  props: ComponentProps<typeof SheetPrimitive.Description>,
): JSX.Element => <SheetPrimitive.Description data-slot="sheet-description" {...props} />;
