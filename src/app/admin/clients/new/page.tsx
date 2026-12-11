import type { Metadata } from "next";
import Link from "next/link";
import { requireSuperAdmin } from "@/features/auth/session";
import { NewClientForm } from "@/features/clients/forms";

export const metadata: Metadata = { title: "Add a client" };

export default async function NewClientPage() {
  await requireSuperAdmin();
  return (
    <div className="max-w-md">
      <Link href="/admin/clients" className="text-brand underline underline-offset-4">
        Clients
      </Link>
      <h1 className="mt-2 mb-4 text-lead font-semibold">Add a client</h1>
      <NewClientForm />
    </div>
  );
}
