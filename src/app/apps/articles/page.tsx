import { redirect } from "next/navigation";
import { hqBase } from "@/lib/hq";

/** Articles moved into the admin desk; old links and bookmarks land there. */
export default async function Moved() {
  redirect(`${await hqBase()}/admin/articles`);
}
