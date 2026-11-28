import { FeedsSkeleton } from "@/components/hq/hq-skeletons";

/** Shown the moment Feeds is opened, while its data loads. */
export default function Loading() {
  return <FeedsSkeleton />;
}
