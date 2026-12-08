import { Dialog as SheetPrimitive } from "radix-ui";
import type { ComponentProps, JSX } from "react";

export const Sheet = (props: ComponentProps<typeof SheetPrimitive.Root>): JSX.Element => (
  <SheetPrimitive.Root data-slot="sheet" {...props} />
);
