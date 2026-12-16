-- Migration: Add floor_number and ensure garbage_amount on units table
ALTER TABLE public.units 
ADD COLUMN IF NOT EXISTS garbage_amount NUMERIC(12, 2) DEFAULT 0.00;

ALTER TABLE public.units 
ADD COLUMN IF NOT EXISTS floor_number TEXT DEFAULT 'Ground Floor';
