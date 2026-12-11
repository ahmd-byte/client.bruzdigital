import { Button } from "@/components/ui/button";
import { signOut } from "./actions";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <Button type="submit" variant="quiet" size="compact" className="-mx-3 min-h-11">
        Sign out
      </Button>
    </form>
  );
}
