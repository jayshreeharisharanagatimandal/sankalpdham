# Sankalpdham Admin

Admin application for donations, expenses, folders, users, and roles. MongoDB Atlas stores application data and account credentials. User login uses mobile number and password; email is an optional contact field.

## Setup

1. Copy `.env.example` to `.env.local` and fill in MongoDB Atlas and Cloudinary values.
2. Install dependencies with `npm install`.
3. Seed the initial administrator with `npm run seed:admin`.
4. Start the application with `npm run dev`.

The seed script creates or updates the fixed Super Admin account for mobile `9909520532`. The Super Admin receives every permission in the database, including permissions added later. Set `ADMIN_PASSWORD` to the password to seed.

Donation and expense permissions are scoped by default: `donations.view` and `expenses.view` show a user only records they created. `donations.view_all` and `expenses.view_all` allow a leader to see every matching entry and its contributor. The seed creates `Donation Entry`, `Expense Entry`, `Data Entry`, and read-only `Team Leader` roles. Entry details show the creator/time and latest editor/time.

## Vercel environment variables

Add `MONGODB_URI`, `MONGODB_DB`, `ADMIN_MOBILE`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and the three `CLOUDINARY_*` variables from `.env.example`. Add `NEXT_PUBLIC_SITE_URL` for your deployed URL. Keep database credentials and admin password server-only; never prefix them with `NEXT_PUBLIC_`.

Run `npm run seed:admin` locally against the production Atlas database once after creating it. Do not run this from a public deployment build.

## Speed

`vercel.json` runs the server in Mumbai (`bom1`). Keep it in the same region as the MongoDB Atlas cluster: every query travels between the two, so a distant region makes each page several seconds slower.

Database indexes are created by `npm run seed:admin`, or on their own with `npm run db:indexes`.
