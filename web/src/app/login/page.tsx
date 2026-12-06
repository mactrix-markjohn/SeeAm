import { config } from "@/lib/config";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return <LoginForm demo={config.demoMode} />;
}
