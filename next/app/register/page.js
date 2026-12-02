import { Suspense } from "react";
import AuthPage from "@/src/components/customer/AuthPage";

export const metadata = {
  title: "Create an account | Deskinculture Spa",
  description: "Create your Deskinculture Spa account.",
};

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <AuthPage mode="register" />
    </Suspense>
  );
}
