import { createBrowserClient } from "@supabase/ssr";

// Client Supabase côté navigateur.
// L'adresse du projet et la clé publishable viennent de .env.local, jamais commité.
// La session est gardée dans un cookie, que les pages côté serveur pourront aussi lire.
export function creerClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
