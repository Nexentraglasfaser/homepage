import {connect,run} from '../../../scripts/photo-backup/worker.mjs';
Deno.serve(async(request)=>{
 if(request.method!=='POST')return new Response(null,{status:405});
 const {ticket}=await request.json().catch(()=>({}));
 if(typeof ticket!=='string'||!/^[a-f0-9]{64}$/.test(ticket))return new Response(null,{status:403});
 const supabaseUrl=Deno.env.get('SUPABASE_URL')!;
 const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
 try{
  // This key is used only to redeem a single-use ticket issued by the database scheduler.
  const claim=await fetch(supabaseUrl+'/rest/v1/rpc/ops_archive_claim',{method:'POST',
   headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},body:JSON.stringify({p_ticket:ticket})});
  if(!claim.ok)return new Response(null,{status:503});
  const account=await claim.json();
  if(!account)return new Response(null,{status:403});
  const db=await connect({supabaseUrl,supabaseKey:Deno.env.get('SUPABASE_ANON_KEY')!,...account});
  return Response.json(await run(db));
 }catch{return new Response(null,{status:503});}
});
