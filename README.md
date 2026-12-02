This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

### Configure Supabase

1. Copy `.env.example` to `.env.local`.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and either `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` from your Supabase project's API settings. These are public client keys; never use a service-role or secret key in this app.
3. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor. It creates the app tables and profile trigger, grants authenticated users access protected by owner-only RLS, and configures the private profile-avatar bucket and policies. It is safe to run again after schema-cache or setup issues. If `PGRST205` persists, make sure `public` is enabled in the project's Data API exposed schemas.
4. In Supabase Auth URL Configuration, set your site URL and allow the app's callback URL (for local development, `http://localhost:3000/auth/callback`). Add the deployed callback URL when deploying.

Email/password auth must be enabled in the Supabase Auth providers. If email confirmation is on, new users need to confirm their email before they can log in.

### Configure the AI assistant

1. Add your OpenAI API key to `OPENAI_API_KEY` in `.env.local`.
2. Keep it server-only: do not prefix it with `NEXT_PUBLIC_` and never commit the real key.
3. Restart the development server after changing environment variables.

The AI workspace returns a clear configuration error until this key is set.

### Run the app

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
