import { redirect } from "next/navigation";
import { hqBase } from "@/lib/hq";

/** Insights moved into the admin desk; old links and bookmarks land there. */
export default async function Moved() {
  redirect(`${await hqBase()}/admin/insights`);
}
