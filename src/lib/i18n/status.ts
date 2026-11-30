/** A short word on a piece's Malay version, for the admin lists. */
export function malayLabel(status: string | null): string {
  switch (status) {
    case "ready":
      return "Malay ready";
    case "stale":
      return "Malay to check";
    case "pending":
      return "Malay in progress";
    case "failed":
      return "Malay failed";
    default:
      return "No Malay yet";
  }
}
