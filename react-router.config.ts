import type { Config } from "@react-router/dev/config";

export default {
  ssr: true,
  // Fly terminates TLS at its edge and forwards plain HTTP, and
  // react-router-serve does not enable express's `trust proxy`. The server
  // therefore sees request.url as http:// while the browser sends an
  // https:// Origin header, which trips React Router's CSRF origin check on
  // every action submission (POST /route.data -> 400 Bad Request).
  // Explicitly allow our deployed hosts. Local dev/e2e are same-origin and
  // unaffected by this list.
  allowedActionOrigins: [
    "mm-money-minder-1e8f.fly.dev",
    "mm-money-minder-1e8f-staging.fly.dev",
  ],
} satisfies Config;
