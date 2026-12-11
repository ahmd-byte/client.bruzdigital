"use client";

import {
  Choice,
  type Option,
  TextArea,
  TextInput,
  useFormAction,
} from "@/components/shared/form-fields";
import { Alert, Notice } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/forms";
import { addMember, changeStatus, createProject, saveProgress, saveProject } from "./actions";
import { milestoneStatusNames, projectStatusNames, type ProjectStatus } from "./rules";
import type { Milestone } from "./service";

type Details = {
  name: string;
  type: string;
  description: string | null;
  start_date: string | null;
  target_date: string | null;
};

function Dates({ state, project }: { state: FormState; project?: Details }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextInput
        state={state}
        name="startDate"
        label="Start date (optional)"
        type="date"
        initial={project?.start_date}
      />
      <TextInput
        state={state}
        name="targetDate"
        label="Target date (optional)"
        type="date"
        initial={project?.target_date}
      />
    </div>
  );
}

const typeOptions = (types: string[]) => types.map((value) => ({ value, label: value }));

export function NewProjectForm({
  clients,
  staff,
  templates,
  types,
  clientId,
}: {
  clients: Option[];
  staff: Option[];
  templates: Option[];
  types: string[];
  clientId?: string;
}) {
  const [state, action, pending] = useFormAction(createProject);
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <Choice
        state={state}
        name="organisationId"
        label="Client"
        options={clients}
        blank="Choose a client"
        initial={clientId}
      />
      <TextInput state={state} name="name" label="Project name" autoComplete="off" />
      <Choice
        state={state}
        name="type"
        label="Type"
        options={typeOptions(types)}
        blank="Choose a type"
      />
      <Choice
        state={state}
        name="templateId"
        label="Milestones"
        hint="You can change these afterwards."
        options={templates}
        blank="Start with none"
      />
      <Choice
        state={state}
        name="leadId"
        label="Project lead"
        options={staff}
        blank="Choose a lead"
      />
      <Dates state={state} />
      <TextArea
        state={state}
        name="description"
        label="Description (optional)"
        hint="The client sees this."
      />
      <Button
        type="submit"
        className="justify-self-start"
        pendingLabel={pending ? "Creating…" : undefined}
      >
        Create project
      </Button>
    </form>
  );
}

export function EditProjectForm({
  id,
  project,
  types,
}: {
  id: string;
  project: Details;
  types: string[];
}) {
  const [state, action, pending] = useFormAction(saveProject.bind(null, id));
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <TextInput
        state={state}
        name="name"
        label="Project name"
        autoComplete="off"
        initial={project.name}
      />
      <Choice
        state={state}
        name="type"
        label="Type"
        options={typeOptions(types)}
        initial={project.type}
      />
      <Dates state={state} project={project} />
      <TextArea
        state={state}
        name="description"
        label="Description (optional)"
        hint="The client sees this."
        initial={project.description}
      />
      <div className="flex items-center gap-3">
        <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
          Save
        </Button>
        <Notice>{pending ? undefined : state.notice}</Notice>
      </div>
    </form>
  );
}

export function StatusForm({ id, options }: { id: string; options: ProjectStatus[] }) {
  const [state, action, pending] = useFormAction(changeStatus.bind(null, id));
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <Choice
        state={state}
        name="status"
        label="New status"
        hint="The client sees this straight away."
        options={options.map((value) => ({ value, label: projectStatusNames[value] }))}
      />
      <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
        Change status
      </Button>
    </form>
  );
}

export function ProgressForm({
  projectId,
  milestone,
  people,
  assigned,
}: {
  projectId: string;
  milestone: Milestone;
  people: Option[];
  assigned: string[];
}) {
  const [state, action, pending] = useFormAction(saveProgress.bind(null, projectId, milestone.id));
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <Choice
        state={state}
        name="status"
        label="Status"
        options={Object.entries(milestoneStatusNames).map(([value, label]) => ({ value, label }))}
        initial={milestone.status}
      />
      <TextInput
        state={state}
        name="completion"
        label="How much is done, %"
        hint="Used while in progress. Completed is always 100, not started is always 0."
        type="number"
        min={0}
        max={100}
        inputMode="numeric"
        initial={String(milestone.completion)}
      />
      <fieldset>
        <legend className="text-ui font-medium">Working on this</legend>
        {people.map(({ value, label }) => (
          <label key={value} className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              name="people"
              value={value}
              defaultChecked={assigned.includes(value)}
              className="size-5 accent-brand"
            />
            {label}
          </label>
        ))}
      </fieldset>
      <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
        Save progress
      </Button>
    </form>
  );
}

export function AddMemberForm({ id, staff }: { id: string; staff: Option[] }) {
  const [state, action, pending] = useFormAction(addMember.bind(null, id));
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <Choice state={state} name="userId" label="Person" options={staff} blank="Choose a person" />
      <Button type="submit" pendingLabel={pending ? "Adding…" : undefined}>
        Add to project
      </Button>
    </form>
  );
}
