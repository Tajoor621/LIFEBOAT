import { createFileRoute } from "@tanstack/react-router";
import { AshoreApp } from "@/components/ashore/ashore-app";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <AshoreApp />;
}
