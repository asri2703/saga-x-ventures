import { redirect } from "next/navigation";
import { hqBase } from "@/lib/hq";

/** Articles moved into the admin desk; old links and bookmarks land there. */
export default async function Moved(props: PageProps<"/apps/articles/[id]">) {
  const { id } = await props.params;
  redirect(`${await hqBase()}/admin/articles/${encodeURIComponent(id)}`);
}
