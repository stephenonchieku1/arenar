-- Migration: Add garbage_amount to units table
ALTER TABLE public.units 
ADD COLUMN IF NOT EXISTS garbage_amount NUMERIC(12, 2) DEFAULT 0.00;
