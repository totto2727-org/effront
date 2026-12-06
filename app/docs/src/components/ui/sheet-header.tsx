import type { ComponentProps, JSX } from "react";

export const SheetHeader = (props: ComponentProps<"div">): JSX.Element => (
  <div data-slot="sheet-header" {...props} />
);
