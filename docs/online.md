# Put EV360 online

Three parts: the database (Supabase), the API (Render) and the website (Vercel). Online there is no demo: every driver, dealer and admin needs an email account, and nobody pays inside EV360. The dealer records the payments.

| Part | State on 2 January 2027 |
|---|---|
| Database | Ready. Project `grab-ev360`, schema 13, test dealers and Sok Dara |
| Email accounts | To make, step 1 |
| API | To make, step 3. The file [render.yaml](../render.yaml) has the settings |
| Website | https://grab-ev360.vercel.app shows the old version until step 4 |

## 1. Make the accounts

1. Open the [users of the project](https://supabase.com/dashboard/project/yibkxqrokasdyrypxjkk/auth/users). Press **Add user**, then **Create new user**. Write the email and a password, and keep **Auto Confirm User** on.
2. Make three: one admin, one dealer, one driver.
3. Turn off sign-ups: **Authentication**, **Sign In / Providers**, switch off **Allow new users to sign up**. A stranger without a role sees nothing anyway.

## 2. Give each account its role

Run this in the [SQL editor](https://supabase.com/dashboard/project/yibkxqrokasdyrypxjkk/sql/new) with your three addresses. It answers with three rows.

```sql
insert into public.profiles (auth_user_id, role, driver_id, dealer_id, dealer_role)
select u.id, x.role, x.driver_id, x.dealer_id, x.dealer_role
from (values
  ('admin@example.com',  'admin',  null,            null,         null),
  ('dealer@example.com', 'dealer', null,            'dlr_test_a', 'manager'),
  ('driver@example.com', 'driver', 'drv_test_dara', null,         null)
) x(email, role, driver_id, dealer_id, dealer_role)
join auth.users u on u.email = x.email
returning role;
```

A dealer without an active manager account cannot get trade-ins. Later the admin links more dealers on the admin page.

## 3. Start the API on Render

1. The code must be on the GitHub branch `main` first.
2. On [Render](https://dashboard.render.com) choose **New**, **Blueprint**, and this repository.
3. Render asks for `SUPABASE_SERVICE_ROLE_KEY`. Copy the **secret key** from [API Keys](https://supabase.com/dashboard/project/yibkxqrokasdyrypxjkk/settings/api-keys). Paste it only there. `ASSISTANT_KEY` is a free Gemini key for the EV Assistant. Leave it empty if you have no key: the assistant then answers from its own texts.
4. Open the address of the service with `/v1/health` at the end. It must say `"ok":true,"demo":false,"version":13`.

On the free plan the API sleeps when nobody uses it. The first page then waits up to a minute. Open it once before you show it.

## 4. Connect the website on Vercel

In the Vercel project, **Settings**, **Environment Variables**, for Production:

| Name | Value |
|---|---|
| `VITE_DEPLOY_ENV` | `production` |
| `VITE_API_URL` | the address of the API, such as `https://ev360-api.onrender.com`, without `/v1` |

Then **Deployments**, **Redeploy**. Sign in: drivers at `/app`, dealers at `/dealer`, staff at `/admin`.

## The offline version

`start-ev360.cmd` needs no internet after the first start. It uses its own test data on this computer, with the demo payments. It never reads or changes the online data. Use it when the internet fails at the presentation.

## Copies of the data

| Command | What it saves in `.local/backups` |
|---|---|
| `pnpm db:backup` | The test data of this computer. Close EV360 first |
| `pnpm db:backup online` | Every table of the Supabase project in `.env`, as JSON. Photos and passwords are not in it |

Both only read. The copies can hold personal data, so never put them on GitHub or in a chat.
