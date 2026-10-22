import { spawn } from "node:child_process";
import { resolve } from "node:path";

const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "3107"], {
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_OPTIONS: `--require=${JSON.stringify(resolve("tests/browser/mock-services.cjs"))}`,
    NEXT_PUBLIC_SUPABASE_URL: "https://pinterest-description-db.test",
    SUPABASE_SERVICE_ROLE_KEY: "test-only-service-key",
    SESSION_SECRET: "pinterest-description-browser-test-only",
    AUTOMATION_USER_ID: "browser-test-owner",
    CRON_SECRET: "test-cron-secret",
    ADMIN_EMAIL: "owner@test.invalid",
    ADMIN_PASSWORD: "test-only-password",
    ETSY_API_KEY: "test-etsy-key",
    ETSY_ACCESS_TOKEN: "",
    ETSY_REFRESH_TOKEN: "",
    PINTEREST_ACCESS_TOKEN: "",
    INSTAGRAM_ACCESS_TOKEN: "",
    OPENAI_API_KEY: ""
  }
});
process.on("SIGINT", () => child.kill("SIGINT"));
process.on("SIGTERM", () => child.kill("SIGTERM"));
child.on("exit", code => process.exit(code ?? 0));
