import { redirect } from "next/navigation";
export default function Demo() {
  redirect("/dashboard?demo=1");
}
