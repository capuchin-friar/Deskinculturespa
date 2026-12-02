import { Suspense } from "react";
import AuthPage from "@/src/components/customer/AuthPage";

export const metadata = {
  title: "Sign in | Deskinculture Spa",
  description: "Sign in to your Deskinculture Spa account.",
};

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <AuthPage mode="login" />
    </Suspense>
  );
}
