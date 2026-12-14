-- A team can have up to TWO Sales Leads: add teams.sales_lead_2_id (+ the Envers aud column).
-- Run once per database (Intellectt, intellectt_load). The test profile (ddl-auto=update) adds the
-- column by itself; production (ddl-auto=validate) needs this script before deploying.
ALTER TABLE teams ADD COLUMN IF NOT EXISTS sales_lead_2_id BIGINT;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name = 'teams_sales_lead_2_fk') THEN
    ALTER TABLE teams ADD CONSTRAINT teams_sales_lead_2_fk FOREIGN KEY (sales_lead_2_id) REFERENCES users(id);
  END IF;
END $$;
ALTER TABLE teams_aud ADD COLUMN IF NOT EXISTS sales_lead_2_id BIGINT;
