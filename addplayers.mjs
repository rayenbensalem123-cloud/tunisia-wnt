import fs from 'node:fs'
const parse=f=>Object.fromEntries(fs.readFileSync(f,'utf8').split(/\r?\n/).filter(l=>l.includes('=')&&!l.startsWith('#')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(),l.slice(i+1).trim().replace(/^[\"']|[\"']$/g,'')]}))
const local=parse('.env.local'); const dev=parse('.vercel/.env.development.local')
const url=local.NEXT_PUBLIC_SUPABASE_URL; const key=dev.SUPABASE_SERVICE_ROLE_KEY
const H={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'return=representation'}
for(const p of [{name:'Amani Mahmoud',jersey_number:10},{name:'Nermine Ben Khaled',jersey_number:15}]){
  const r=await fetch(url+'/rest/v1/members',{method:'POST',headers:H,body:JSON.stringify({...p, role:'player', position:'MIDFIELDER', team_category:'SENIORS'})})
  const b=await r.json()
  console.log(p.name, r.status, JSON.stringify(b).slice(0,200))
}
