import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmAction } from "@/components/shared/confirm-action";
import { requireSuperAdmin } from "@/features/auth/session";
import { getAiUsage } from "@/features/drafts/service";
import { retryJob } from "@/features/github/actions";
import { getIntegrations } from "@/features/github/service";
import { getEmailHealth } from "@/features/notifications/service";
import { jobNames } from "@/lib/jobs/names";
import { currentTime, formatDateTime } from "@/lib/dates";

export const metadata: Metadata = { title: "Integrations" };

/** Work is normally picked up within a minute. */
const LATE_MS = 10 * 60_000;

const emailModes = {
  local: "Test inbox only. Nothing is really sent.",
  resend: "On.",
  off: "Switched off. Notifications still appear in the portal.",
};

export default async function IntegrationsPage() {
  await requireSuperAdmin();
  const { receiving, runnerReady, repositories, failed, waiting, oldestDue } =
    await getIntegrations();
  const ai = await getAiUsage();
  const email = await getEmailHealth(currentTime());
  const late = oldestDue !== null && currentTime() - Date.parse(oldestDue) > LATE_MS;

  return (
    <div className="max-w-3xl">
      <h1 className="mb-6 text-lead font-semibold">Integrations</h1>

      <section aria-labelledby="github">
        <h2 id="github" className="font-semibold">
          GitHub
        </h2>
        <p className={receiving ? "text-muted" : "text-danger"}>
          {receiving
            ? "Ready to receive signed events. This doesn’t mean a GitHub account is sending any."
            : "Switched off: no webhook secret is set. Everything else still works."}
        </p>
        {repositories.length === 0 ? (
          <p className="mt-3">
            No repositories connected. Connect one from a project’s GitHub tab.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {repositories.map(({ id, full_name, last_event_at, projects }) => (
              <li key={id} className="py-3">
                <p className="font-medium break-words">{full_name}</p>
                <p className="break-words text-muted">
                  <Link
                    href={`/admin/projects/${projects.id}/github`}
                    className="text-brand underline underline-offset-4"
                  >
                    {projects.name}
                  </Link>
                  {last_event_at
                    ? `, last activity received ${formatDateTime(last_event_at)}`
                    : ", nothing received yet"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="ai" className="mt-10">
        <h2 id="ai" className="font-semibold">
          AI drafts
        </h2>
        <p className="text-muted">
          {ai.model
            ? `Using ${ai.model}. Today: ${ai.calls} ${ai.calls === 1 ? "request" : "requests"}, about $${ai.spentUsd.toFixed(2)} of the $${ai.budgetUsd.toFixed(2)} limit.`
            : "Switched off: no AI is set up. Updates are written by hand."}
        </p>
      </section>

      <section aria-labelledby="email" className="mt-10">
        <h2 id="email" className="font-semibold">
          Staff email
        </h2>
        <p className="text-muted">{emailModes[email.mode]}</p>
        <p className={email.failed > 0 ? "text-danger" : "text-muted"}>
          Last 7 days: {email.sent} sent, {email.failed} failed.
        </p>
      </section>

      <section aria-labelledby="jobs" className="mt-10">
        <h2 id="jobs" className="font-semibold">
          Background work
        </h2>
        {!runnerReady && <p className="text-danger">Switched off: no job runner secret is set.</p>}
        <p className={late ? "text-danger" : "text-muted"}>
          {waiting === 0
            ? "Nothing is waiting."
            : `${waiting} ${waiting === 1 ? "job is" : "jobs are"} waiting${late ? ", some for over 10 minutes. The job runner may have stopped" : ""}.`}
        </p>
        {failed.length === 0 ? (
          <p className="text-muted">Nothing has failed.</p>
        ) : (
          <>
            <h3 className="mt-4 mb-2 font-medium text-danger">Failed</h3>
            <ul className="divide-y divide-line border-y border-line">
              {failed.map(({ id, kind, attempts, last_error, finished_at }) => {
                const name = jobNames[kind] ?? kind;
                return (
                  <li key={id} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="font-medium break-words">{name}</p>
                      <p className="break-words text-muted">
                        Gave up after {attempts} tries
                        {finished_at && ` on ${formatDateTime(finished_at)}`}
                        {last_error && `: ${last_error}`}
                      </p>
                    </div>
                    <div className="shrink-0">
                      <ConfirmAction
                        label="Try again"
                        accessibleLabel={`Try again: ${name}`}
                        title="Try this again?"
                        description="It runs the next time the job runner does."
                        action={retryJob.bind(null, id)}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
