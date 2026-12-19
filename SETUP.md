# InkDigi (DeepSeek via dl.new version): set up as a NEW Vercel project

This version reads handwriting with a DeepSeek model through dl.new (OpenAI-compatible API). It does not use Gemini. Your other InkDigi project is not touched if you follow these steps in a NEW folder.

## IMPORTANT: image reading may not work on dl.new
dl.new's own docs (github.com/directionally-local/installer, the `dl claude` section) say "Not supported: images and PDFs (DeepSeek can't read them)". Its API section lists `deepseek/deepseek-v4.1-flash-1017` as the model for the OpenAI-style route and does not mention image input. This was NOT tested here (no key available). So your first photo may be refused. If that happens the Convert page shows a yellow box with the service's own message, and you can still press "Use basic reader anyway" (low accuracy on handwriting).
If dl.new refuses images, a vision-capable model is needed. Options: switch to api.deepseek.com (see "Switching later"), or use a model that accepts images. Do not guess a model id: check the provider's docs.

## About limits
Your dl.new free plan is a weekly token allowance (10M DeepSeek tokens a week at the time of writing, with no card). It resets every Monday at 00:00 UTC. When it is used up, requests pause until the reset. The site shows a clear message for that.

## Translation (Hindi, Marathi, English)
The Convert page has a Translate list under the Result box. It uses the same /api/ocr function with a different request shape (`translateOnly`), so it needs no new environment variable and no new Vercel setting: the same `DEEPSEEK_API_KEY` is used, and the key stays on the server.
Long text is sent in parts of about 2500 characters, one request per part, and joined again in the same order. Each translation uses tokens from your weekly dl.new allowance, the same as reading a page does.
If the model cuts an answer short, the app shows "This part of the text was too long for one translation" instead of quietly saving half a translation.

## 1. Get your dl.new key
You already have it. If you lose it, run `dl api-key` (a dl command) or open https://dl.new/keys. Do not paste it in chat, in the code, or in any VITE_ variable. It goes only into Vercel (step 3).

## 2. Make a new folder and a new Vercel project
1. Unzip this project into a NEW folder, for example `inkdigi-dl`. Do not unzip over your old project folder.
2. Open a terminal in that folder and run: `npm install`
3. Run: `vercel` (if you are not logged in, it asks you to log in first).
   - "Set up and deploy?" Yes.
   - "Link to existing project?" NO. Create a new project.
   - Project name: for example `inkdigi-dl`. This decides the new link (inkdigi-dl.vercel.app, or a similar name if taken).
   - Accept the defaults for the rest.

## 3. Add the key in Vercel
1. Open the Vercel dashboard, click the NEW project, Settings, Environment Variables.
2. Add a variable named exactly `DEEPSEEK_API_KEY` and paste your dl.new key as the value. Tick Production (Preview and Development are optional).
3. Nothing else is needed. These optional variables have defaults:
   - `DEEPSEEK_BASE_URL` = `https://api.dl.new/v1`
   - `DEEPSEEK_MODEL` = `deepseek/deepseek-v4.1-flash-1017` (the current free DeepSeek model id on dl.new's public models list at api.dl.new/v1/providers)

## 4. Deploy
Run: `vercel --prod`
Environment variables only apply to new deployments, so always redeploy after adding or changing one.

## 5. Test
1. Open `https://YOUR-NEW-LINK/api/ocr`. You should see `{"ok":true,"provider":"deepseek","baseUrl":"https://api.dl.new/v1","model":"deepseek/deepseek-v4.1-flash-1017","keySet":true}`.
   - A 404 or a web page: the `api` folder was not deployed. Run `vercel --prod` from the folder that contains `api/` and `package.json`.
   - `"keySet":false`: the name is not exactly `DEEPSEEK_API_KEY`, or you did not redeploy after adding it.
2. Go to Convert, upload a photo of made-up handwriting (not private pages), press Convert. The result badge should say "Read by: AI (deepseek, ...)".

## If something fails
The Convert page shows a yellow box with the reason, plus Retry AI and "Use basic reader anyway".
- "rejected the key or the request" plus a quoted message: the quoted part is the service's own reason. If it talks about images or content type, see the IMPORTANT section.
- "weekly dl.new allowance is reached": wait for Monday 00:00 UTC or upgrade the plan, then retry.
- "took too long": use a smaller or clearer photo, or one page at a time.
The Vercel dashboard, your project, Logs shows the real error for each failed call. It never shows the key.

## Switching later to api.deepseek.com
Get a key at https://platform.deepseek.com (pay-per-token with a topped-up balance). In Vercel set `DEEPSEEK_API_KEY` to that key, `DEEPSEEK_BASE_URL` = `https://api.deepseek.com`, `DEEPSEEK_MODEL` = `deepseek-flash`, then `vercel --prod`. DeepSeek's docs (api-docs.deepseek.com/guides/vision) say `deepseek-flash` accepts images. That was not tested here either.

## Local test (optional)
Copy `.env.example` to `.env`, put your key in it, then run `vercel dev`. Plain `npm run dev` has no /api, so only the basic reader works.

Keys go ONLY in Vercel env vars. Never in the code, in chat, or in any VITE_ variable.
