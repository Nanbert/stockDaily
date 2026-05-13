-- Migration: 0015_badge_celebrated
-- Add is_celebrated column to badges table

ALTER TABLE badges ADD COLUMN is_celebrated INTEGER DEFAULT 0;
