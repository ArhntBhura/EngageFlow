import { Login } from "@/components/login";
export default function Page() {
  return <Login signup enabled={process.env.DATA_MODE === "postgres"} />;
}
