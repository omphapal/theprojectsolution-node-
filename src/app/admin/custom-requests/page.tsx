import { redirect } from "next/navigation";

/** The old address of the request list; kept so bookmarks keep working. */
export default function OldCustomRequests() {
  redirect("/admin/requests");
}
