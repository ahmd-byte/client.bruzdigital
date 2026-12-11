import { formatDate } from "@/lib/dates";
import { panel, panelSides } from "@/components/shared/client-look";
import { cn } from "@/lib/utils";
import type { OwnUpdate } from "./service";
import { UpdateBody } from "./update-body";

type Props = { updates: OwnUpdate[]; as?: "h2" | "h3"; hideProject?: boolean };

/** Updates as the client reads them. */
export function UpdateList({ updates, as: Heading = "h2", hideProject }: Props) {
  return (
    <ul className={cn(panel, panelSides, "divide-y divide-line")}>
      {updates.map((update) => (
        <li key={update.id} className="py-6">
          <article>
            <Heading className="font-semibold break-words">{update.title}</Heading>
            <p className="text-ui break-words text-muted">
              <time dateTime={update.published_at}>{formatDate(update.published_at)}</time>
              {!hideProject && `, ${update.projects.name}`}
              {update.milestones && `, ${update.milestones.name}`}
            </p>
            <UpdateBody update={update} />
          </article>
        </li>
      ))}
    </ul>
  );
}
