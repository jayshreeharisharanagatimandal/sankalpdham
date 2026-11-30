import { redirect } from "next/navigation";

// There is no public website yet: send everyone to the app.
// /admin shows the home screen when signed in, or the sign-in page if not.
export default function Home() {
  redirect("/admin");
}
