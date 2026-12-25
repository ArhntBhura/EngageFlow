import { Login } from "@/components/login";
import { auth } from "@/lib/auth-server";
export default function Page() {
  return <Login signup enabled={!!auth()} />;
}
