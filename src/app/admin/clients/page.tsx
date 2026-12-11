import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/shared/states";
import { Pager } from "@/components/shared/pager";
import { Button, buttonStyles } from "@/components/ui/button";
import { InputField, SelectField } from "@/components/ui/field";
import { requireSuperAdmin } from "@/features/auth/session";
import { clientStatuses } from "@/features/clients/schemas";
import { listClients } from "@/features/clients/service";
import { statusNames } from "@/features/clients/status";
import { formatDate } from "@/lib/dates";
import { pageNumber, PAGE_SIZE } from "@/lib/paging";

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: PageProps<"/admin/clients">) {
  await requireSuperAdmin();
  const params = await searchParams;
  const search = typeof params.search === "string" ? params.search.trim().slice(0, 160) : "";
  const status = clientStatuses.find((value) => value === params.status);
  const page = pageNumber(params.page);
  const found = await listClients({ search, status, page });
  const clients = found.slice(0, PAGE_SIZE);
  const filtered = search !== "" || status !== undefined;

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h1 className="text-lead font-semibold">Clients</h1>
        <Link href="/admin/clients/new" className={buttonStyles({ size: "compact" })}>
          Add client
        </Link>
      </div>
      <form className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <InputField label="Business name" name="search" type="search" defaultValue={search} />
        <SelectField label="Status" name="status" defaultValue={status ?? ""}>
          <option value="">All except archived</option>
          {clientStatuses.map((value) => (
            <option key={value} value={value}>
              {statusNames[value]}
            </option>
          ))}
        </SelectField>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>

      {clients.length === 0 ? (
        filtered ? (
          <EmptyState
            title="No clients match"
            description="Try a different name or status."
            action={
              <Link href="/admin/clients" className={buttonStyles({ variant: "secondary" })}>
                Show all
              </Link>
            }
          />
        ) : (
          <EmptyState
            title="No clients yet"
            description="Add your first client to invite them to the portal."
          />
        )
      ) : (
        <>
          <table className="hidden w-full text-left sm:table">
            <thead>
              <tr className="border-b border-line text-muted">
                {["Business", "Industry", "Status", "Added"].map((heading) => (
                  <th key={heading} scope="col" className="py-2 pr-4 font-medium">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {clients.map((client) => (
                <tr key={client.id} className="border-b border-line hover:bg-frost">
                  <th scope="row" className="pr-4 font-medium break-words">
                    <Link
                      href={`/admin/clients/${client.id}`}
                      className="block py-2.5 text-brand hover:underline"
                    >
                      {client.name}
                    </Link>
                  </th>
                  <td className="pr-4">{client.industry ?? "Not given"}</td>
                  <td className="pr-4">{statusNames[client.status]}</td>
                  <td className="whitespace-nowrap">{formatDate(client.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="divide-y divide-line border-y border-line sm:hidden">
            {clients.map((client) => (
              <li key={client.id}>
                <Link href={`/admin/clients/${client.id}`} className="block py-3">
                  <span className="block font-medium break-words text-brand">{client.name}</span>
                  <span className="text-muted">
                    {statusNames[client.status]}, added {formatDate(client.created_at)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <Pager
        path="/admin/clients"
        params={{ search, status: status }}
        page={page}
        more={found.length > PAGE_SIZE}
      />
    </>
  );
}
