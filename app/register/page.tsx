import { redirect } from "next/navigation";

// The registration page is now the edit mode of the home screen.
export default function RegisterPage() {
  redirect("/?edit=1");
}
