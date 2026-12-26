import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import {as,sql,q,fails,newUser,window,TERMS,ASSENT} from './helpers.mjs';
const CONSENT='guardian-consent-2026-12-25-v1',PRIVACY='children-privacy-2026-12-25-v1';
const token=(c)=>c.repeat(64);
let rate=0;
const rateKey=()=>String(++rate).padStart(64,'0');
const start=({email='minor@example.test',dob='2010-05-12',guardian='guardian@example.test',relationship='parent',t=token('a'),photo=false,video=false,marketing=false}={})=>{
 const raw=sql(`select private.guardian_consent_start(${q(email)},date ${q(dob)},'Guardian Example',${q(guardian)},null,${q(relationship)},false,false,false,${q(CONSENT)},${q(PRIVACY)},${photo},${video},${marketing},${q(t)},${q(rateKey())})`);
 return JSON.parse(raw);
};
const review=(id,decision='verified',reviewer=newUser())=>{sql(`select private.guardian_consent_review(${q(id)},${q(decision)},'guardian_callback','Confirmed guardianship through an independently verified callback.',${q(reviewer.id)},true)`);return reviewer;};
const registerMinor=(u,dob='2010-05-12',assent=true,version=ASSENT)=>as(u.id,`select public.register('Minor Builder','Zimbabwe','solo','agentic-ai',false,true,date ${q(dob)},${assent},${version===null?'null':q(version)},${q(TERMS)})`);
const verified=({email,t=token('b'),photo=false,video=false,marketing=false,...rest}={})=>{const req=start({email,t,photo,video,marketing,...rest});sql(`select private.guardian_confirm_contact(${q(t)},true,true,true,${photo},${video},${marketing})`);review(req.request_id);return{req,t};};
before(()=>window('building'));

test('guardian RPCs are server-only and service role cannot read private tables directly',()=>{const sig='public.guardian_confirm_contact(text,boolean,boolean,boolean,boolean,boolean,boolean)';assert.equal(sql(`select has_function_privilege('anon',${q(sig)},'execute')`),'f');assert.equal(sql(`select has_function_privilege('authenticated',${q(sig)},'execute')`),'f');assert.equal(sql(`select has_function_privilege('service_role',${q(sig)},'execute')`),'t');assert.equal(sql(`select has_function_privilege('service_role','public.guardian_review_queue()','execute')`),'t');assert.equal(sql(`select has_table_privilege('service_role','private.guardian_consents','SELECT')`),'f');assert.equal(sql(`select has_table_privilege('anon','private.guardian_consents','SELECT')`),'f');assert.equal(sql(`select has_table_privilege('authenticated','private.guardian_consents','SELECT')`),'f');});
test('13–17 participant cannot be approved with no guardian consent',()=>{const u=newUser({email:'minor-no-consent@example.test'});fails(()=>registerMinor(u),'guardian_consent_required');assert.equal(sql(`select count(*) from public.profiles where user_id=${q(u.id)}`),'0');});
test('participant-submitted request stores no guardian consent and remains pending',()=>{const email='minor-pending@example.test',t=token('c');const req=start({email,t});assert.equal(sql(`select guardian_authority_confirmed::text||','||participation_consent_given::text||','||privacy_notice_acknowledged::text from private.guardian_consents where id=${q(req.request_id)}`),'false,false,false');const u=newUser({email});fails(()=>registerMinor(u),'guardian_verification_pending');});
test('verified guardian consent plus participant assent permits registration',()=>{const email='minor-verified@example.test';const{req}=verified({email,t:token('d')});const u=newUser({email});registerMinor(u);assert.equal(sql(`select status from private.guardian_consents where id=${q(req.request_id)}`),'guardian_consent_verified');assert.equal(sql(`select age_band from private.participant_eligibility where user_id=${q(u.id)}`),'minor');assert.equal(sql(`select count(*) from private.participant_assents where user_id=${q(u.id)} and document_version=${q(ASSENT)}`),'1');});
test('reviewer must affirm no personal, family, financial or other conflict and declaration is audited',()=>{
 const t=token('V'),req=start({email:'minor-conflict-attestation@example.test',t});
 sql(`select private.guardian_confirm_contact(${q(t)},true,true,true,false,false,false)`);
 const reviewer=newUser({email:'independent-reviewer@example.test'});
 fails(()=>sql(`select private.guardian_consent_review(${q(req.request_id)},'verified','guardian_callback','Independently checked guardianship evidence.',${q(reviewer.id)},false)`),'reviewer_conflict_attestation_required');
 assert.equal(sql(`select status from private.guardian_consents where id=${q(req.request_id)}`),'guardian_verification_required');
 sql(`select private.guardian_consent_review(${q(req.request_id)},'verified','guardian_callback','Independently checked guardianship evidence.',${q(reviewer.id)},true)`);
 assert.equal(sql(`select metadata->>'conflict_free_attestation' from private.guardian_consent_events where consent_id=${q(req.request_id)} and event_type='review_verified'`),'true');
});
test('guardian cannot review their own child consent',()=>{const email='minor-parent-review@example.test',t=token('v');const req=start({email,guardian:'parent-review@example.test',t});sql(`select private.guardian_confirm_contact(${q(t)},true,true,true,false,false,false)`);const parent=newUser({email:'parent-review@example.test'});fails(()=>sql(`select private.guardian_consent_review(${q(req.request_id)},'verified','guardian_callback','Confirmed guardianship through an independently verified callback.',${q(parent.id)},true)`),'reviewer_conflict_of_interest');});
test('participant cannot approve guardian consent',()=>{const{req}=verified({email:'minor-self-approve@example.test',t:token('e')});assert.equal(sql(`select has_function_privilege('authenticated','private.guardian_consent_review(uuid,text,text,text,uuid,boolean)','execute')`),'f');const u=newUser({email:'minor-self-approve@example.test'});fails(()=>as(u.id,`select private.guardian_consent_review(${q(req.request_id)},'verified','guardian_callback','Should be denied.',${q(u.id)},true)`),'permission denied');});
test('guardian affirmative consent is required before contact verification is accepted',()=>{const t=token('w');start({email:'minor-no-affirmation@example.test',t});fails(()=>sql(`select private.guardian_confirm_contact(${q(t)},false,false,false,false,false,false)`),'guardian_consent_required');const out=JSON.parse(sql(`select private.guardian_confirm_contact(${q(t)},true,true,true,false,false,false)`));assert.equal(out.status,'guardian_verification_required');});
test('guardian-selected publicity permissions are recorded separately and default off',()=>{const email='minor-guardian-publicity@example.test';const{req}=verified({email,t:token('x'),photo:true,video:false,marketing:false});assert.equal(sql(`select publicity_photo::text||','||publicity_video::text||','||publicity_marketing::text from private.guardian_consents where id=${q(req.request_id)}`),'true,false,false');});
test('contact-verification token expires',()=>{const t=token('f'),{request_id}=start({email:'minor-expired@example.test',t});sql(`update private.guardian_consent_tokens set expires_at=now()-interval '1 second' where consent_id=${q(request_id)} and purpose='contact'`);fails(()=>sql(`select private.guardian_confirm_contact(${q(t)},true,true,true,false,false,false)`),'verification_token_expired_or_used');});
test('contact-verification token cannot be replayed',()=>{const t=token('g');start({email:'minor-replay@example.test',t});sql(`select private.guardian_confirm_contact(${q(t)},true,true,true,false,false,false)`);fails(()=>sql(`select private.guardian_confirm_contact(${q(t)},true,true,true,false,false,false)`),'verification_token_expired_or_used');});
test('anon and authenticated cannot read guardian records',()=>{start({email:'minor-private@example.test',t:token('h')});assert.equal(sql(`select has_table_privilege('anon','private.guardian_consents','SELECT')`),'f');assert.equal(sql(`select has_table_privilege('authenticated','private.guardian_consents','SELECT')`),'f');fails(()=>as(null,'select * from private.guardian_consents'),'permission denied');const u=newUser({email:'minor-private@example.test'});fails(()=>as(u.id,'select * from private.guardian_consents'),'permission denied');});
test('participant cannot query another participant guardian record',()=>{start({email:'minor-a@example.test',t:token('i')});const u=newUser({email:'minor-b@example.test'});fails(()=>as(u.id,'select * from private.guardian_consents'),'permission denied');});
test('DOB and guardian information are absent from profile and dashboard responses',()=>{const email='minor-no-pii@example.test';verified({email,t:token('j')});const u=newUser({email});registerMinor(u);const profile=as(u.id,'select to_jsonb(p) from public.profiles p');const dash=as(u.id,'select public.get_my_dashboard()');assert.equal(profile.includes('date_of_birth'),false);assert.equal(profile.includes('guardian_email'),false);assert.equal(dash.includes('guardian@example.test'),false);assert.equal(dash.includes('Guardian Example'),false);assert.equal(dash.includes('2010-05-12'),false);assert.match(dash,/guardian_consent_verified/);});
test('participant cannot grant optional publicity permissions',()=>{const email='minor-no-publicity@example.test',t=token('k');const req=start({email,t,photo:true,video:true,marketing:true});sql(`select private.guardian_confirm_contact(${q(t)},true,true,true,false,false,false)`);review(req.request_id);const u=newUser({email});registerMinor(u);assert.equal(sql(`select publicity_photo::text||','||publicity_video::text||','||publicity_marketing::text from private.guardian_consents where id=${q(req.request_id)}`),'false,false,false');});
test('guardian withdrawal revokes eligibility and suspends participant',()=>{const email='minor-withdraw@example.test';const{req}=verified({email,t:token('l')});const u=newUser({email});registerMinor(u);const t=token('m');sql(`select private.guardian_withdrawal_start(${q(req.request_id)},'guardian@example.test',${q(t)},${q(rateKey())})`);sql(`select private.guardian_confirm_withdrawal(${q(t)})`);assert.equal(sql(`select status from private.guardian_consents where id=${q(req.request_id)}`),'guardian_consent_withdrawn');assert.equal(sql(`select active::text from private.participant_eligibility where user_id=${q(u.id)}`),'false');assert.equal(sql(`select status from public.profiles where user_id=${q(u.id)}`),'withdrawn');fails(()=>registerMinor(u),'guardian_consent_withdrawn');});
test('rejected consent blocks registration',()=>{const email='minor-rejected@example.test',t=token('n');const req=start({email,t});sql(`select private.guardian_confirm_contact(${q(t)},true,true,true,false,false,false)`);review(req.request_id,'rejected');const u=newUser({email});fails(()=>registerMinor(u),'guardian_consent_rejected');});
test('under-13 child cannot start guardian consent or register',()=>{fails(()=>start({email:'under13@example.test',dob:'2015-01-01',t:token('o')}),'under13_ineligible');const u=newUser({email:'under13-login@example.test'});fails(()=>as(u.id,`select public.register('Under 13','','solo','',false,true,date '2015-01-01',false,null,${q(TERMS)})`),'under13_ineligible');});
test('every team member must have an individually active eligibility record',()=>{const adult=newUser({email:'team-adult@example.test'});as(adult.id,`select public.register('Adult Builder','','solo','',false,true,date '2000-01-01',false,null,${q(TERMS)})`);const email='team-minor@example.test';verified({email,t:token('p')});const minor=newUser({email});registerMinor(minor);sql(`select private.assert_team_members_eligible(array[${q(adult.id)}::uuid,${q(minor.id)}::uuid])`);sql(`update private.participant_eligibility set active=false where user_id=${q(minor.id)}`);fails(()=>sql(`select private.assert_team_members_eligible(array[${q(adult.id)}::uuid,${q(minor.id)}::uuid])`),'team_member_ineligible');});
test('participant assent is required and version checked',()=>{const email='minor-assent@example.test';verified({email,t:token('q')});const u=newUser({email});fails(()=>registerMinor(u,'2010-05-12',false),'participant_assent_required');fails(()=>registerMinor(u,'2010-05-12',true,'old-version'),'assent_documents_outdated');});
test('consent versions, timestamps and review history are preserved',()=>{const email='minor-versions@example.test';const{req}=verified({email,t:token('r')});const g=JSON.parse(sql(`select row_to_json(g) from private.guardian_consents g where id=${q(req.request_id)}`));assert.equal(g.consent_document_version,CONSENT);assert.equal(g.privacy_notice_version,PRIVACY);assert.ok(g.guardian_consent_given_at);assert.ok(g.guardian_contact_verified_at);assert.ok(g.verified_at);assert.equal(sql(`select count(*) from private.guardian_consent_events where consent_id=${q(req.request_id)}`),'3');});
test('client-supplied age booleans cannot bypass server-side guardian checks',()=>{const u=newUser({email:'minor-tampered@example.test'});fails(()=>as(u.id,`select public.register('Tampered','','solo','',false,true,date '2012-01-01',true,${q(ASSENT)},${q(TERMS)})`),'guardian_consent_required');});
test('adult registration retains independent registration without guardian or minor assent',()=>{const u=newUser({email:'adult-regression@example.test'});as(u.id,`select public.register('Adult Builder','','solo','',false,true,date '1999-06-01',false,null,${q(TERMS)})`);assert.equal(sql(`select age_band from private.participant_eligibility where user_id=${q(u.id)}`),'adult');assert.equal(sql(`select count(*) from private.participant_assents where user_id=${q(u.id)}`),'0');});
test('optional publicity permissions can be changed independently through a verified guardian token',()=>{const email='minor-publicity@example.test';const{req}=verified({email,t:token('s')});const t=token('t');sql(`select private.guardian_publicity_start(${q(req.request_id)},'guardian@example.test',${q(t)},${q(rateKey())})`);sql(`select private.guardian_confirm_publicity(${q(t)},false,true,false)`);assert.equal(sql(`select publicity_photo::text||','||publicity_video::text||','||publicity_marketing::text from private.guardian_consents where id=${q(req.request_id)}`),'false,true,false');});
test('guardian event metadata contains no raw contact or birth-date fields',()=>{const email='minor-audit@example.test';const{req}=verified({email,t:token('u')});const meta=sql(`select string_agg(metadata::text,'') from private.guardian_consent_events where consent_id=${q(req.request_id)}`);assert.equal(meta.includes('guardian@example.test'),false);assert.equal(meta.includes('2010-05-12'),false);assert.ok(meta.includes('publicity_photo'));assert.ok(meta.includes('publicity_video'));assert.ok(meta.includes('publicity_marketing'));});


test('guardian requests can be opened independently while participant registration stays closed',()=>{
 const prior=JSON.parse(sql('select row_to_json(e) from public.event_settings e where id=true'));
 try {
  assert.equal(sql("select exists(select 1 from information_schema.columns where table_schema='public' and table_name='event_settings' and column_name='guardian_consent_requests_open')::text"),'true');
  assert.equal(sql("select guardian_consent_requests_open::text from public.event_settings where id=true"),'false');
  window('closed');
  sql("update public.event_settings set registration_open=false,guardian_consent_requests_open=false where id=true");
  fails(()=>start({email:'minor-closed-request@example.test',t:token('2')}),'registration_closed');
  sql("update public.event_settings set guardian_consent_requests_open=true where id=true");
  const req=start({email:'minor-open-request-only@example.test',t:token('3')});
  assert.equal(req.status,'guardian_consent_pending');
  assert.equal(sql(`select guardian_authority_confirmed::text||','||participation_consent_given::text||','||privacy_notice_acknowledged::text from private.guardian_consents where id=${q(req.request_id)}`),'false,false,false');
  const adult=newUser({email:'adult-closed-registration@example.test'});
  fails(()=>as(adult.id,`select public.register('Adult Builder','Zimbabwe','solo','agentic-ai',false,true,date '2000-01-01',false,null,${q(TERMS)})`),'registration_closed');
  const minor=newUser({email:'minor-no-guardian-while-request-open@example.test'});
  fails(()=>registerMinor(minor),'registration_closed');
  fails(()=>start({email:'under13-staging-gate@example.test',dob:'2015-01-01',t:token('4')}),'under13_ineligible');
 } finally {
  sql(`update public.event_settings set registration_open=${prior.registration_open},registration_opens_at=${q(prior.registration_opens_at)},registration_closes_at=${q(prior.registration_closes_at)} where id=true`);
  sql('update public.event_settings set guardian_consent_requests_open=false where id=true');
 }
});


test('review queue is not callable by anon or authenticated and is available to the service role',()=>{
 assert.equal(sql(`select has_function_privilege('anon','public.guardian_review_queue()','EXECUTE')`),'f');
 assert.equal(sql(`select has_function_privilege('authenticated','public.guardian_review_queue()','EXECUTE')`),'f');
 assert.equal(sql(`select has_function_privilege('service_role','public.guardian_review_queue()','EXECUTE')`),'t');
 assert.equal(sql(`select has_function_privilege('anon','public.guardian_consent_delivery_failed(uuid)','EXECUTE')`),'f');
 assert.equal(sql(`select has_function_privilege('authenticated','public.guardian_consent_delivery_failed(uuid)','EXECUTE')`),'f');
 assert.equal(sql(`select has_function_privilege('service_role','public.guardian_consent_delivery_failed(uuid)','EXECUTE')`),'t');
});


test('expired unverified guardian requests are retired and can be resubmitted',()=>{
 const email='minor-expired-resubmit@example.test';
 const first=start({email,t:token('Z')});
 sql(`update private.guardian_consent_tokens set expires_at=now()-interval '1 second' where consent_id=${q(first.request_id)} and purpose='contact'`);
 const second=start({email,t:token('Y')});
 assert.notEqual(second.request_id,first.request_id);
 assert.equal(sql(`select status from private.guardian_consents where id=${q(first.request_id)}`),'guardian_consent_expired');
 assert.equal(sql(`select count(*) from private.guardian_consent_events where consent_id=${q(first.request_id)} and event_type='consent_expired'`),'1');
 assert.equal(sql(`select count(*) from private.guardian_consent_tokens where consent_id=${q(first.request_id)} and consumed_at is null`),'0');
});

test('failed guardian email delivery invalidates tokens and allows a fresh request',()=>{
 const email='minor-delivery-failed@example.test';
 const first=start({email,t:token('M')});
 sql(`select public.guardian_consent_delivery_failed(${q(first.request_id)}::uuid)`);
 assert.equal(sql(`select status from private.guardian_consents where id=${q(first.request_id)}`),'guardian_consent_delivery_failed');
 assert.equal(sql(`select count(*) from private.guardian_consent_events where consent_id=${q(first.request_id)} and event_type='email_delivery_failed'`),'1');
 assert.equal(sql(`select count(*) from private.guardian_consent_tokens where consent_id=${q(first.request_id)} and consumed_at is null`),'0');
 const second=start({email,t:token('N')});
 assert.notEqual(second.request_id,first.request_id);
});
