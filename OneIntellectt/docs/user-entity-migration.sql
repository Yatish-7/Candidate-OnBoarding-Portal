-- HR / Contracts / Payroll / Accounts users each belong to ONE placement entity (entity isolation):
-- add users.internal_entity (+ the Envers aud column). Run once per database (Intellectt, intellectt_load).
-- The test profile (ddl-auto=update) adds the column by itself; production (ddl-auto=validate) needs this.
ALTER TABLE users ADD COLUMN IF NOT EXISTS internal_entity VARCHAR(255);
ALTER TABLE users_aud ADD COLUMN IF NOT EXISTS internal_entity VARCHAR(255);
