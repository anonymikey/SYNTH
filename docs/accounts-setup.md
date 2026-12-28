# SYNTH accounts setup

Phase 1 adds Supabase Auth, a profile table with Row Level Security, and the workspace login gate. Phase 2 adds saved chats and projects for each signed-in user.

## 1. Apply the database migrations

Open the Supabase project, then **SQL Editor**, and run the files in order:

1. `supabase/migrations/0001_accounts.sql`
2. `supabase/migrations/0002_chats_projects.sql`

These create `public.profiles`, `public.chats` and `public.projects`. Row Level Security limits each row to its owner. A trigger creates one profile for each new auth user, and update triggers keep `updated_at` current.

## 2. Check the environment variables

The Vercel project already has:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

The app also accepts `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and the publishable-key names. Use the anon or publishable key only. Never put the service-role key in a browser variable.

## 3. Set the Supabase redirect URLs

In **Authentication → URL Configuration**:

- **Site URL:** `https://synth.anonymiketech.space`
- **Redirect URLs:**
  - `https://synth.anonymiketech.space/auth/callback`
  - `http://localhost:3000/auth/callback`
  - Add each Vercel preview origin you use, for example `https://your-preview.vercel.app/auth/callback`

## 4. Turn on email confirmation and email codes

In **Authentication → Providers → Email**:

- Enable **Email**.
- Enable **Confirm email** so signup sends a confirmation code.
- Enable **Email OTP** so users can request a sign-in code.
- Set **OTP expiry** to a short value, for example 600 seconds.

In **Authentication → Rate Limits**, check the email send limit. Custom SMTP allows more than the built-in two emails per hour, but keep a sensible limit.

## 5. Put the code in the email templates

In **Authentication → Emails → Templates**, update these templates so each one shows the 6-digit code. Keep the confirmation link as a fallback.

### Confirm signup

Subject: `Your SYNTH confirmation code`

```html
<p>Your SYNTH confirmation code is <strong>{{ .Token }}</strong>.</p>
<p>Enter it on the SYNTH confirmation page. The code expires soon.</p>
<p>If the button does not work, use this link: <a href="{{ .ConfirmationURL }}">Confirm my email</a></p>
```

### Magic Link

Subject: `Your SYNTH sign-in code`

```html
<p>Your SYNTH sign-in code is <strong>{{ .Token }}</strong>.</p>
<p>Enter it on the SYNTH sign-in page. The code expires soon.</p>
<p>If the button does not work, use this link: <a href="{{ .ConfirmationURL }}">Sign in to SYNTH</a></p>
```

### Reset password

Subject: `Your SYNTH password reset code`

```html
<p>Your SYNTH password reset code is <strong>{{ .Token }}</strong>.</p>
<p>Enter it on the SYNTH reset page. The code expires soon.</p>
<p>If the button does not work, use this link: <a href="{{ .ConfirmationURL }}">Reset my password</a></p>
```

## 6. Check the Resend SMTP settings

The project already uses Resend as custom SMTP. Confirm:

- Host: `smtp.resend.com`
- Port: `465`
- Username: `resend`
- Password: the Resend API key
- Sender email: `no-reply@mail.synth.anonymiketech.space`
- Sender name: `SYNTH`

Use **Send test email** in Supabase after saving.

## 7. How the code flow works

- **Signup:** the user enters an email and password. Supabase sends a confirmation code. The user enters the code on `/confirm`.
- **Login:** the user can use a password, or press **Email me a sign-in code**. The code opens `/confirm` and signs the user in.
- **Returning after a long break:** the login page remembers the last email on that device. After 14 days it shows a reminder to request a fresh sign-in code. It does not send an email without the user pressing the button.
- **Password reset:** `/reset` sends a reset code or link. The user enters the code and chooses a new password.
- **Sign out:** the sidebar account menu posts to `/auth/signout` and clears the Supabase session.

## 8. Test the full flow

1. Open `/app` while signed out. It should redirect to `/signup?next=%2Fapp`.
2. Create an account. Enter the code from the email. You should land on `/app`.
3. Open `/app?tab=build`. Sign out. Open `/app?tab=build` again. After sign-in you should return to the build tab.
4. On `/login`, press **Email me a sign-in code**. Enter the code and confirm you reach `/app`.
5. On `/login`, press **Forgot password?**. Reset the password with the code and sign in with the new password.
6. Start a chat or build a project. Wait for the save status to say **Saved**. Reload `/app`. The item appears under **Saved chats** or **Saved projects** in the sidebar.
7. Open a saved item from the sidebar and check that its messages, files and history return. Sign in as a different user and check that the saved items are not visible.

## 9. Enable Google and GitHub sign-in

The login and signup pages show **Continue with Google** and **Continue with GitHub** above the email form. Both use Supabase OAuth and return through `/auth/callback`.

### Google

1. Open Google Cloud Console → **APIs & Services → Credentials**.
2. Create an **OAuth client ID** of type **Web application**.
3. Add an **Authorized redirect URI**:
   - `https://<project-ref>.supabase.co/auth/v1/callback`
   - Use the project ref from the Supabase project URL.
4. Copy the Client ID and Client Secret.
5. In Supabase → **Authentication → Providers → Google**, enable Google and paste the Client ID and Secret, then **Save**.

### GitHub

1. Open GitHub → **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Set **Authorization callback URL** to:
   - `https://<project-ref>.supabase.co/auth/v1/callback`
3. Copy the Client ID.
4. Create a **Client secret** and copy it.
5. In Supabase → **Authentication → Providers → GitHub**, enable GitHub and paste the Client ID and Secret, then **Save**.

### Supabase redirect URLs

In **Authentication → URL Configuration**, the **Redirect URLs** list must include the app origin and `/auth/callback`, for example:

- `https://synth.anonymiketech.space/auth/callback`
- `http://localhost:3000/auth/callback`
- each Vercel preview origin such as `https://synthv0-01-preview.vercel.app/auth/callback`

Do not add the provider callback URL (`https://<project-ref>.supabase.co/auth/v1/callback`) to this list. That URL belongs in Google Cloud and GitHub only.

### Test it

1. Open `/login` and press **Continue with Google**. Choose an account. You should land on `/app`.
2. Sign out and press **Continue with GitHub**. Authorize the app. You should land on `/app`.
3. Check that the same flow works from `/signup`.
4. If the provider is not enabled, the page returns to `/login` with a message that social sign-in did not finish.
