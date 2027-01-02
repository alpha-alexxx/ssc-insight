-- Case-insensitive email uniqueness for Better Auth accounts (SR-7).
-- Better Auth stores and looks up lowercased emails; the original
-- "User_email_key" index is case-sensitive, so this expression index adds the
-- case-insensitive guarantee. Intentionally raw SQL because the Prisma schema
-- cannot express an expression index.
CREATE UNIQUE INDEX "User_email_lower_key" ON "ssc_insight"."User" (lower("email"));
