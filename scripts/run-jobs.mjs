// Runs waiting background jobs on the LOCAL portal, which must be running (npm run dev).
import { post } from "./local-portal.mjs";

console.log(
  await post("/api/jobs/run", { authorization: `Bearer ${process.env.JOB_RUNNER_SECRET}` }),
);
