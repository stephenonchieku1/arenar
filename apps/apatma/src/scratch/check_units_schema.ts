import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://syixylpvdgskdsvrmrsc.supabase.co';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN5aXh5bHB2ZGdza2RzdnJtcnNjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDIzNjQyOTUsImV4cCI6MjA1Nzk0MDI5NX0.O1n_uT4l0n9-kUvT8zM9Vj15N0W0J5_2q_85-8X95zM';

const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  const { data, error } = await supabase.from('units').select('*').limit(3);
  console.log('Sample unit data:', data);
  if (error) console.error('Error fetching units:', error);
}

main().catch(console.error);
