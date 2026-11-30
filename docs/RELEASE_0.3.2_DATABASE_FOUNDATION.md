# Release 0.3.2 — Database foundation

Initial baseline migration is missing; duplicate migration prefixes detected. Prisma CLI unavailable, so baseline SQL is intentionally not handcrafted. On network-enabled isolated environment: install dependencies/lockfile; validate and generate Prisma client; use `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script` to generate reviewed baseline SQL; normalize migration timestamps; test clean DB and upgrade clone; backup/restore and verify constraints. Do not deploy to production until passed.
