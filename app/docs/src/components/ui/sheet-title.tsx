import { Dialog as SheetPrimitive } from "radix-ui";
import type { ComponentProps, JSX } from "react";

export const SheetTitle = (props: ComponentProps<typeof SheetPrimitive.Title>): JSX.Element => (
  <SheetPrimitive.Title data-slot="sheet-title" {...props} />
);
