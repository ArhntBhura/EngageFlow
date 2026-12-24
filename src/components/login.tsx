"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { Panel, Action, Logo } from "./ui/common";
import { Button } from "./ui/button";
export function Login({
  signup = false,
  enabled,
}: {
  signup?: boolean;
  enabled: boolean;
}) {
  const router = useRouter();
  const [message, show] = useState(""),
    {
      register,
      handleSubmit,
      formState: { isSubmitting },
    } = useForm<{ email: string; password: string }>(),
    title = signup ? "Create account" : "Sign in";
  return (
    <main className="max-w-md mx-auto stack py-20 px-5">
      <Logo />
      <Panel title={title}>
        <form
          className="stack"
          onSubmit={handleSubmit(async (input) => {
            try {
              const client = auth().auth,
                result = signup
                  ? await client.signUp(input)
                  : await client.signInWithPassword(input);
              if (result.error) throw result.error;
              if (!result.data.session)
                return show(
                  "Check your email to verify your account. Workspace membership is managed by an administrator.",
                );
              sessionStorage.removeItem("demo");
              sessionStorage.removeItem("workspace");
              router.push("/dashboard");
            } catch (e) {
              show(e instanceof Error ? e.message : "Authentication failed");
            }
          })}
        >
          <label>
            Email
            <input type="email" required {...register("email")} />
          </label>
          <label>
            Password
            <input
              type="password"
              minLength={8}
              required
              {...register("password")}
            />
          </label>
          {!enabled && (
            <p>
              Account access requires a configured Supabase workspace. Explore
              the local demo without credentials.
            </p>
          )}
          {message && <p role="status">{message}</p>}
          <Button disabled={isSubmitting || !enabled}>{title}</Button>
          <Link className="link" href={signup ? "/login" : "/signup"}>
            {signup ? "Already have an account? Sign in" : "Create an account"}
          </Link>
          <Action to="/demo" secondary>
            Try Live Demo
          </Action>
        </form>
      </Panel>
    </main>
  );
}
