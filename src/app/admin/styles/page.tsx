import { requireAdmin } from "@/lib/auth";
import { LibraryAdmin } from "../library-admin";

// Importing a ZIP can take a while (unzipping, storing each file).
export const maxDuration = 60;

export default async function AdminStyles() {
  await requireAdmin(); // pages render in parallel with the layout, so each checks before loading data
  return <LibraryAdmin kind="style" />;
}
