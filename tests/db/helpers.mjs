import { spawn, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const args=['-X','-q','-t','-A','-v','ON_ERROR_STOP=1'];
export const q=(v)=>v===null?'null':\`'\${String(v).replaceAll("'","''")}'\`;
export const sql=(text)=>execFileSync('psql',[...args,'-c',text],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const wrap=(user,text)=>{const role=user?(user==='service'?'service_role':'authenticated'):'anon';const sub=user&&user!=='service'?user:'';return \`begin; set local role \${role}; set local request.jwt.claim.sub = \${q(sub)}; \${text}; commit;\`;};
export const as=(user,text)=>sql(wrap(user,text));
export const asAsync=(user,text)=>new Promise((resolve)=>{const child=spawn('psql',[...args,'-c',wrap(user,text)]);let out='',err='';child.stdout.on('data',(d)=>out+=d);child.stderr.on('data',(d)=>err+=d);child.on('close',(code)=>resolve({ok:code===0,out:out.trim(),err}));});
export const fails=(fn,pattern)=>assert.throws(fn,(e)=>new RegExp(pattern).test(String(e.stderr))||assert.fail(String(e.stderr)));
export function newUser({verified=true,email}={}){const id=randomUUID();const address=email??\`u-\${id.slice(0,13)}@example.test\`;sql(\`insert into auth.users values (\${q(id)},\${q(address)},\${verified?'now()':'null'})\`);return{id,email:address};}
export const TERMS='draft-2026-12-24';
export const ASSENT='participant-assent-2026-12-25-v1';
export const registerSql=(name='Test Builder',ageAttested=true)=>\`select public.register(\${q(name)},'Zimbabwe','undecided','agentic-ai',false,\${ageAttested},date '2000-01-01',false,null,\${q(TERMS)})\`;
export function participant(name){const u=newUser();as(u.id,registerSql(name));return u;}
export const window=(phase)=>{const at={before:['-1 day','+1 day','+8 days'],building:['-1 day','-1 hour','+7 days'],closed:['-10 days','-9 days','-1 hour']}[phase];sql(\`update public.event_settings set registration_open=true,registration_opens_at=now()+interval '\${at[0]}',registration_closes_at=now()+interval '30 days',event_opens_at=now()+interval '\${at[1]}',submissions_close_at=now()+interval '\${at[2]}',judging_ends_at=now()+interval '40 days',results_at=now()+interval '41 days'\`);};
