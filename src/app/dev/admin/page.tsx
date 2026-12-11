import type { Metadata } from "next";
import { AdminPreview } from "./preview";

export const metadata: Metadata = { title: "Admin layout preview" };

export default function Page() {
  return <AdminPreview />;
}
