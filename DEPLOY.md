# Deploy TeamPilot

## Deploy on Vercel

1. From the repository root, sign in with the Vercel CLI and link a Hobby project. Keep Fluid compute enabled. Vercel detects the default Express app exported from `server.ts`. The build writes static files to `public/` for Vercel to serve. [Express on Vercel](https://vercel.com/docs/frameworks/backend/express)

   ```sh
   vercel login
   vercel link
   ```

2. Add provider keys as server environment variables in each deployment environment that needs AI. These commands use Gemini as an example.

   ```sh
   vercel env add GEMINI_API_KEY_1 preview
   vercel env add GEMINI_API_KEY_1 production
   ```

   - Gemini accepts `GEMINI_API_KEY_1`, `GEMINI_API_KEY_2`, further numbered keys, and `GEMINI_API_KEY`. Use `GEMINI_MODEL` to override the model.
   - OpenRouter uses `OPEN_ROUTER_API_KEY` and optionally `OPEN_ROUTER_MODEL`.
   - Groq uses `GROQ_API_KEY` and optionally `GROQ_MODEL`. Groq handles text requests only.
   - `AI_TOTAL_BUDGET_MS` defaults to `240000` and can be lowered on Vercel. Local 9router is unavailable on Vercel. The demo works with no AI keys.

3. Deploy to Preview, check `/` and `/api/health` at the returned URL, then deploy to Production.

   ```sh
   vercel deploy
   vercel deploy --prod
   ```

TeamPilot allows PDFs up to 3 MB and caps the entire JSON body at 4 MiB. Large text additions can exceed that cap when sent with a PDF. Vercel Hobby with Fluid compute allows 300 seconds per function invocation and a 4.5 MB payload. The in-memory rate limiter allows 20 AI requests per IP per minute per instance. [Vercel Functions limits](https://vercel.com/docs/functions/limitations)

## Deploy on Cloud Run

### Build and deploy

1. Use a clean checkout of the release with Node.js 22 and an authenticated `gcloud` CLI. Select a billing-enabled Google Cloud project. Cloud Run builds the checked-in `Dockerfile` when deployed with `--source .`. The deployer and Cloud Build identity need the permissions listed in the source deployment guide. [Cloud Run source deployments](https://docs.cloud.google.com/run/docs/deploying-source-code)

   ```sh
   PROJECT_ID=your-project-id
   REGION=asia-southeast1
   SERVICE=teampilot
   RUN_SA="teampilot-run@${PROJECT_ID}.iam.gserviceaccount.com"

   gcloud services enable run.googleapis.com cloudbuild.googleapis.com \
     artifactregistry.googleapis.com secretmanager.googleapis.com \
     --project "$PROJECT_ID"
   gcloud iam service-accounts create teampilot-run --project "$PROJECT_ID"
   ```

2. The example uses OpenRouter for live AI. Create `teampilot-openrouter` in Secret Manager and grant the runtime service account `roles/secretmanager.secretAccessor` on that secret. The example uses version `1`. Use the version you provision. For a demo-only first deployment, omit the `--update-secrets` option. [Cloud Run secrets](https://docs.cloud.google.com/run/docs/configuring/services/secrets)

   ```sh
   gcloud secrets add-iam-policy-binding teampilot-openrouter \
     --project "$PROJECT_ID" --member "serviceAccount:$RUN_SA" \
     --role roles/secretmanager.secretAccessor
   ```

3. Deploy from the repository root. The container sets `NODE_ENV=production`, serves the Vite build, and listens on the port Cloud Run supplies. This example sets a request timeout that accommodates the upstream fallback and retry path. The instance and concurrency settings are starting values for a public demo. [Container contract](https://docs.cloud.google.com/run/docs/container-contract), [Request timeout](https://docs.cloud.google.com/run/docs/configuring/request-timeout), [Public access](https://docs.cloud.google.com/run/docs/authenticating/public)

   ```sh
   gcloud run deploy "$SERVICE" --source . \
     --project "$PROJECT_ID" --region "$REGION" --service-account "$RUN_SA" \
     --port 8080 --timeout 1000s --memory 1Gi --concurrency 8 --max-instances 2 \
     --update-secrets OPEN_ROUTER_API_KEY=teampilot-openrouter:1 \
     --allow-unauthenticated

   SERVICE_URL=$(gcloud run services describe "$SERVICE" \
     --project "$PROJECT_ID" --region "$REGION" --format='value(status.url)')
   curl -fsS "$SERVICE_URL/api/health"
   curl -fsSI "$SERVICE_URL/"
   ```

### Runtime configuration

- Configure provider keys as optional Secret Manager environment variables. Set at least one provider for live AI. `callChatJson` tries configured providers in order: 9router, Gemini, OpenRouter, then Groq. The server includes the JSON Schema in the prompt and in `response_format`. It retries HTTP 400 with `json_object` on the same provider and retries invalid structured output once. The attempts share the `AI_TOTAL_BUDGET_MS` budget. Keep all keys in the server runtime.
- `NINEROUTER_BASE_URL` must point to a reachable 9router API base when 9router runs separately. Set it with `--update-env-vars`. The default `http://localhost:20128/v1` points inside the container. Give the runtime service account access to the 9router secret in the same way as for OpenRouter, then add `NINEROUTER_API_KEY` with `--update-secrets`.
- See `.env.example` for provider key names and optional model overrides. Select models that support the input types used in the demo.
- Cloud Run supplies `PORT` and `K_SERVICE`. Leave those settings to Cloud Run. `/api/health` returns `ok`, `aiConfigured`, and `providers`, containing configured provider names in call order. A successful health response confirms server availability and key presence when configured. Check model access and provider quota with an actual request.

### Verify the deployed revision

- Open the service URL in an incognito Chrome window. Load `Thử demo HACK@HUSTLY`, check the `Dữ liệu giả lập` label, navigate through all seven steps, move a Kanban task, and reload to verify persistence. Confirm a checklist item and reset with `Đặt lại demo`. Reload again and confirm the workspace opens at `Nhập đề bài`.
- With live AI configured, run the flow with a short public brief and a valid PDF. Check error feedback on an invalid PDF. Confirm that the production responses include `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, and `X-Frame-Options`, and that Chrome loads the scripts and styles without CSP violations.
- Review Cloud Run logs for startup failures, `429` responses, and upstream errors. If a revision fails the smoke test and a working revision already exists, send traffic back to that revision. [Cloud Run rollback](https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration)

   ```sh
   gcloud run services update-traffic "$SERVICE" \
     --project "$PROJECT_ID" --region "$REGION" \
     --to-revisions PREVIOUS_REVISION=100
   ```

## Known limitations

- The public demo has no accounts or database. Workspace data lives in the current browser. PDF contents are held in memory and must be selected again after reload. Reset clears the local workspace. The organizer overview uses synthetic aggregates.
- AI actions send submitted brief and team data to a configured provider. Use public briefs and fictional profiles. PDF support, latency, and quotas depend on the provider and model. Submission checks are manual.
- The application allows 20 AI requests per IP per minute per instance, across all AI endpoints. Counters reset when the instance restarts. Users on a shared network can share a quota, and multiple instances have independent counters. JSON is capped at 4 MiB, decoded PDFs at 3 MB, and pasted text at 120,000 characters after trimming.

## Local verification

Run `npm run lint && npm test && npm run build`. The tests stub provider responses. Use `npm start` to smoke-test the production Express app and `/api/health` locally.
