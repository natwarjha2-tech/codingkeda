-- Per-course sale terms (price, struck-out price, access days) for the live C and DSA courses.
-- ADDITIVE ONLY: adds three OPTIONAL columns to "Course". They have no default and
-- allow NULL, so every existing course keeps exactly the same data and keeps using
-- the standard plan (₹599 for 3 months). Nothing is dropped, renamed or rewritten.
ALTER TABLE "Course" ADD COLUMN "salePrice" INTEGER,
ADD COLUMN "listPrice" INTEGER,
ADD COLUMN "accessDays" INTEGER;
