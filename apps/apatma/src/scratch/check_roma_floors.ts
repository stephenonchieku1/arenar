import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://syixylpvdgskdsvrmrsc.supabase.co';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN5aXh5bHB2ZGdza2RzdnJtcnNjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDIzNjQyOTUsImV4cCI6MjA1Nzk0MDI5NX0.O1n_uT4l0n9-kUvT8zM9Vj15N0W0J5_2q_85-8X95zM';

const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  const { data: props } = await supabase.from('properties').select('*');
  console.log('Properties:', props?.map(p => ({ id: p.id, name: p.name })));

  const roma = props?.find(p => p.name.toLowerCase().includes('roma'));
  if (roma) {
    const { data: units } = await supabase.from('units').select('*').eq('property_id', roma.id);
    console.log(`Units for Roma (${roma.name}):`, units?.map(u => ({ id: u.id, unit_number: u.unit_number, floor_number: u.floor_number })));
  } else {
    console.log('No Roma property found');
  }
}

main().catch(console.error);
