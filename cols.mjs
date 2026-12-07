import fs from 'node:fs'
const parse=f=>Object.fromEntries(fs.readFileSync(f,'utf8').split(/\r?\n/).filter(l=>l.includes('=')&&!l.startsWith('#')).map(l=>{const i=l.indexOf('=');return [l.slice(0,i).trim(),l.slice(i+1).trim().replace(/^[\"']|[\"']$/g,'')]}))
const local=parse('.env.local'); const dev=parse('.vercel/.env.development.local')
const url=local.NEXT_PUBLIC_SUPABASE_URL; const key=dev.SUPABASE_SERVICE_ROLE_KEY
const H={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'}
const r=await fetch(url+'/rest/v1/members?select=*&limit=1',{headers:H})
const body=await r.json()
console.log('status', r.status)
console.log(Object.keys(body[0]||{}).join(', '))
// also try insert with minimal fields to see error
const r2=await fetch(url+'/rest/v1/members',{method:'POST',headers:{...H,Prefer:'return=representation'},body:JSON.stringify({name:'__test__'})})
console.log('insert test:', r2.status, (await r2.text()).slice(0,300))
if(r2.status<300){ await fetch(url+'/rest/v1/matches?name=eq.__test__',{method:'DELETE',headers:H}) }
