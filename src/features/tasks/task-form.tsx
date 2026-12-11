"use client";

import {
  Choice,
  type Option,
  TextArea,
  TextInput,
  useFormAction,
} from "@/components/shared/form-fields";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { saveTask } from "./actions";
import { priorityNames, taskStatusNames } from "./schemas";
import type { Task } from "./service";

const options = (names: Record<string, string>): Option[] =>
  Object.entries(names).map(([value, label]) => ({ value, label }));

export function TaskForm({
  projectId,
  milestones,
  people,
  task,
  milestoneId,
}: {
  projectId: string;
  milestones: Option[];
  /** Missing when the person can only have tasks of their own. */
  people?: Option[];
  task?: Task;
  milestoneId?: string;
}) {
  const [state, action, pending] = useFormAction(saveTask.bind(null, projectId, task?.id ?? null));
  return (
    <form action={action} noValidate className="grid gap-4">
      <Alert>{state.error}</Alert>
      <TextInput state={state} name="title" label="Task" autoComplete="off" initial={task?.title} />
      <Choice
        state={state}
        name="milestoneId"
        label="Milestone"
        options={milestones}
        initial={task?.milestone_id ?? milestoneId}
      />
      <Choice
        state={state}
        name="status"
        label="Status"
        options={options(taskStatusNames)}
        initial={task?.status ?? "to_do"}
      />
      <Choice
        state={state}
        name="priority"
        label="Priority"
        options={options(priorityNames)}
        initial={task?.priority ?? "normal"}
      />
      {people && (
        <Choice
          state={state}
          name="assigneeId"
          label="Given to"
          options={people}
          blank="Nobody yet"
          initial={task?.assignee_id}
        />
      )}
      <TextInput
        state={state}
        name="dueDate"
        label="Due date (optional)"
        type="date"
        initial={task?.due_date}
      />
      <TextInput
        state={state}
        name="githubUrl"
        label="GitHub link (optional)"
        inputMode="url"
        autoComplete="off"
        spellCheck={false}
        initial={task?.github_url}
      />
      <TextArea
        state={state}
        name="description"
        label="Description (optional)"
        initial={task?.description}
      />
      <TextArea state={state} name="notes" label="Notes (optional)" initial={task?.notes} />
      <Button type="submit" pendingLabel={pending ? "Saving…" : undefined}>
        Save task
      </Button>
    </form>
  );
}
