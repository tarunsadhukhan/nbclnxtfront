import { redirect } from "next/navigation";

/** The sidebar links the section name itself here: open the read-only list. */
export default function Page() {
  redirect("/dashboardportal/gratuity/details");
}
