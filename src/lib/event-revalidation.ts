import { revalidatePath } from "next/cache";

/**
 * Revalidates public event gallery surfaces alongside admin and student views
 * whenever events or event gallery photos change.
 */
export function revalidateEventGalleryPaths(eventId?: string) {
  revalidatePath("/");
  revalidatePath("/ankuran");
  revalidatePath("/admin/events");
  revalidatePath("/admin/students");
  revalidatePath("/admin/analytics");
  revalidatePath("/dashboard");
  if (eventId) {
    revalidatePath(`/events/${eventId}`);
  }
}
