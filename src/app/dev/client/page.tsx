import type { Metadata } from "next";
import { ClientPreview } from "./preview";

export const metadata: Metadata = { title: "Client layout preview" };

export default function Page() {
  return <ClientPreview />;
}
