import type { Metadata } from "next";
import { ActionNotice } from "@/components/shared/action-notice";
import {
  MilestoneStrip,
  MilestoneTimeline,
  ProgressLine,
} from "@/components/shared/milestone-rail";
import { EmptyState, ErrorState, Skeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { InputField, SelectField, TextareaField } from "@/components/ui/field";
import { sampleMilestones } from "../sample";

export const metadata: Metadata = { title: "Design system" };

const colours = [
  ["Brand", "bg-brand"],
  ["Ink", "bg-ink"],
  ["Muted", "bg-muted"],
  ["Control", "bg-control"],
  ["Line", "bg-line"],
  ["Turquoise", "bg-turquoise"],
  ["Turquoise text", "bg-turquoise-text"],
  ["Orange", "bg-orange"],
  ["Orange text", "bg-orange-text"],
  ["Success", "bg-success"],
  ["Danger", "bg-danger"],
] as const;

const sizes = [
  ["Display 30", "text-display"],
  ["Title 24", "text-title"],
  ["Lead 20", "text-lead"],
  ["Body 16", "text-body"],
  ["UI 14", "text-ui"],
  ["Label 12", "text-label"],
] as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line py-8">
      <h2 className="mb-4 text-lead font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default function DesignPage() {
  return (
    <main className="mx-auto max-w-[55rem] px-4 py-8 sm:px-8">
      <h1 className="mb-1 text-title font-semibold">Design system</h1>
      <p className="mb-8 text-muted">Development only. All content is sample data.</p>

      <Section title="Colour">
        <ul className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
          {colours.map(([name, fill]) => (
            <li key={name} className="flex items-center gap-3 text-ui">
              <span aria-hidden className={`size-8 rounded-control ${fill}`} />
              {name}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Type">
        <ul className="flex flex-col gap-2">
          {sizes.map(([name, size]) => (
            <li key={name} className={size}>
              {name}: We build tech. You build business. 1,234
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Approve design</Button>
          <Button variant="secondary">Request changes</Button>
          <Button variant="quiet">View history</Button>
          <Button variant="danger">Suspend access</Button>
          <Button disabled>Unavailable</Button>
          <Button pendingLabel="Saving…">Save</Button>
          <Button size="compact">Compact</Button>
        </div>
      </Section>

      <Section title="Forms">
        <form className="grid max-w-md gap-4">
          <InputField label="Company name" name="company" autoComplete="organization" />
          <InputField
            label="Email"
            name="email"
            type="email"
            autoComplete="off"
            spellCheck={false}
            defaultValue="aina@"
            error="Enter a full email address, like name@company.com."
          />
          <SelectField label="Project type" name="type">
            <option>Website development</option>
            <option>Business automation</option>
          </SelectField>
          <TextareaField
            label="What should change?"
            name="feedback"
            hint="Your project lead will see this."
          />
        </form>
      </Section>

      <Section title="Milestone rail">
        <div className="grid gap-8 sm:grid-cols-2">
          <MilestoneTimeline milestones={sampleMilestones} />
          <div className="flex flex-col gap-6">
            <MilestoneStrip milestones={sampleMilestones} />
            <ProgressLine label="Online store progress" percent={50} />
          </div>
        </div>
      </Section>

      <Section title="Messages">
        <ActionNotice
          title="The homepage design needs your approval"
          action={<Button>Review the design</Button>}
        />
        <EmptyState
          as="h3"
          title="No updates yet"
          description="Your project lead will post the first one when work begins."
        />
        <ErrorState as="h3" />
        <div className="flex flex-col gap-2">
          <Skeleton className="w-1/3" />
          <Skeleton className="w-2/3" />
        </div>
      </Section>

      <Section title="Dialog">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary">Open dialog</Button>
          </DialogTrigger>
          <DialogContent
            title="Approve this design?"
            description="We’ll start building from this version."
          >
            <div className="flex flex-wrap justify-end gap-3">
              <DialogClose asChild>
                <Button variant="secondary">Cancel</Button>
              </DialogClose>
              <DialogClose asChild>
                <Button>Approve design</Button>
              </DialogClose>
            </div>
          </DialogContent>
        </Dialog>
      </Section>
    </main>
  );
}
