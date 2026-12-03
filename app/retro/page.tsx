import { redirect } from "next/navigation";

// The weekly retro now opens as an overlay on the home; old links land there.
export default function RetroPage() {
  redirect("/");
}
