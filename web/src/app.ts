// Participant dashboard and approved guardian-consent flow.
import { configured, finishSignIn, rpc, select, session, signInWith, signOut, timesConfirmed } from './client.ts';
import { button, field, form, h, options, say, act } from './dom.ts';
import { harare } from './lib.ts';

const root=document.getElementById('app')!;
const SUPPORT='support@mftintelligence.com';
const todayHarare=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Harare',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const v=(k:string)=>p.find(x=>x.type===k)?.value??'';return `${v('year')}-${v('month')}-${v('day')}`;};
let tracks:[string,string][]=[];
let open=true;
const CLOSED='Registration is not open at the moment.';
const panel=(title:string,...children:(Node|string|null|false)[])=>h('section',{class:'panel'},h('h2',{},title),...children.filter(Boolean) as (Node|string)[]);
const text=(f:FormData,k:string)=>String(f.get(k)??'');
const support=()=>h('a',{href:`mailto:${SUPPORT}`},SUPPORT);
async function run(call:Promise<unknown>,done:string){await call;await refresh();return done;}
function signedOut(){root.replaceChildren(panel('Sign in or register',
 !open&&h('p',{},h('strong',{},CLOSED),' If you have already registered, sign in below.'),
 h('p',{},'Sign in with your own Google or GitHub account.'),
 h('div',{class:'row'},button('Continue with Google',()=>signInWith('google')),button('Continue with GitHub',()=>signInWith('github'))),
 h('p',{},'If you cannot access your account, recover it with your sign-in provider or contact ',support(),'.')));}
function profileFields(p:any){return[
 field('Display name',h('input',{name:'name',required:true,minlength:2,maxlength:60,autocomplete:'name',value:p?.display_name??''})),
 field('Country (optional)',h('input',{name:'country',maxlength:60,autocomplete:'country-name',value:p?.country??''})),
 field('How would you like to take part?',h('select',{name:'preference'},...options([['undecided','Not sure yet'],['solo','On my own'],['form','Form a team'],['join','Join a team']],p?.team_preference??'undecided'))),
 field('Track preference',h('select',{name:'track'},...options([['','Not sure yet'],...tracks],p?.track??''))),
 h('label',{class:'check'},h('input',{type:'checkbox',name:'kiro',checked:Boolean(p?.kiro_interest)}),'I would like to hear about Kiro (optional).')
];}
const profileArgs=(f:FormData)=>({p_display_name:text(f,'name'),p_country:text(f,'country'),p_team_preference:text(f,'preference'),p_track:text(f,'track'),p_kiro:f.has('kiro')});
const registrationArgs=(f:FormData)=>({p_name:text(f,'name'),p_country:text(f,'country'),p_preference:text(f,'preference'),p_track:text(f,'track'),p_kiro:f.has('kiro')});
function eligibilityStart(d:any){
 const dob=field('Date of birth',h('input',{type:'date',name:'dob',required:true,autocomplete:'bday',max:todayHarare()}),'Used privately to determine the correct eligibility route. It is not shown on your public profile.');
 return panel('Eligibility and registration',
 d.profile?.status==='withdrawn'&&h('p',{},'Your earlier registration was withdrawn.'),
 h('p',{},'Enter your date of birth. Adults aged 18 or older register independently. Participants aged 13–17 need verified parent/legal-guardian consent and their own assent. Children under 13 cannot register.'),
 form('Continue',async f=>{
  const date=text(f,'dob');if(!date)throw new Error('Enter your date of birth.');
  const today=todayHarare();const birth=new Date(date+'T00:00:00Z');const age=new Date(today+'T00:00:00Z').getUTCFullYear()-birth.getUTCFullYear()-((today.slice(5)<date.slice(5))?1:0);
  if(!Number.isFinite(Date.parse(date))||date>todayHarare())throw new Error('Enter a valid date of birth.');
  if(age<13)return 'This event cannot accept registrations from anyone under 13. Contact the organisers if you need help.';
  if(age<18){minorRequest(d,date);return 'Complete the guardian consent request below.';}
  if(!d.registration_open)return CLOSED+' Adult registration is not available.';
  adultRegistration(d,date);
  return 'Complete your adult registration below.';
 },dob));
}
function adultRegistration(d:any,date:string){
 root.replaceChildren(panel('Adult registration',h('p',{},`Signed in as ${d.email}. Your date of birth is used for eligibility only.`),
 form('Register',f=>run(rpc('register',{...registrationArgs(f),p_age_attested:true,p_dob:date,p_assent:false,p_assent_version:null,p_terms_version:d.settings.terms_version}),'You are registered.'),
 ...profileFields(d.profile),
 h('label',{class:'check'},h('input',{type:'checkbox',name:'age',required:true}),'I confirm the date of birth above is accurate and that I am at least 18.'),
 h('label',{class:'check'},h('input',{type:'checkbox',required:true}),'I agree to the terms, code of conduct and privacy notice.'))),signOutRow());
}
function minorRequest(d:any,date:string){
 root.replaceChildren(panel('Parent or legal guardian consent',
 h('p',{},'Enter the parent or legal guardian’s contact details. The guardian must open the private email link and personally confirm their authority, participation consent and acknowledgement of the children’s privacy notice. MUSITU then independently reviews guardianship authority.'),
 form('Send guardian consent link',async f=>{
  const res=await fetch(`${window.CODEFEST!.supabaseUrl.replace(/\/$/,'')}/functions/v1/guardian-consent`,{method:'POST',headers:{apikey:window.CODEFEST!.anonKey,authorization:`Bearer ${(await session())!.access_token}`,'content-type':'application/json'},body:JSON.stringify({action:'request',participant_date_of_birth:date,participant_email:d.email,guardian_name:text(f,'guardian_name'),guardian_email:text(f,'guardian_email'),guardian_phone:text(f,'guardian_phone'),relationship:text(f,'relationship'),authority_confirmed:false,participation_consent:false,privacy_notice_acknowledged:false,consent_version:d.settings.guardian_consent_version,privacy_version:d.settings.children_privacy_notice_version,photo:f.has('photo'),video:f.has('video'),marketing:f.has('marketing')})});
  const data=await res.json();if(!res.ok)throw new Error(data?.error??'The request could not be sent. Contact the organisers.');
  root.replaceChildren(panel('Check the guardian email',h('p',{},'A time-limited verification link has been sent to the guardian address. Registration remains pending until contact verification, independent human review and participant assent are complete.')),signOutRow());
  return 'Guardian email request submitted.';
 },
 field('Guardian full name',h('input',{name:'guardian_name',required:true,minlength:2,maxlength:120,autocomplete:'name'})),
 field('Guardian email',h('input',{name:'guardian_email',type:'email',required:true,autocomplete:'email'})),
 field('Guardian phone (optional)',h('input',{name:'guardian_phone',type:'tel',autocomplete:'tel'})),
 field('Relationship',h('select',{name:'relationship',required:true},...options([['parent','Parent'],['mother','Mother'],['father','Father'],['legal_guardian','Legal guardian']],''))),
 h('p',{},'The guardian will make any optional publicity choices on the secure consent page. They default to off.'))),signOutRow());
}
function guardianWithdrawalConfirmation(token:string){
 root.replaceChildren(panel('Withdraw guardian consent',
  h('p',{},'If you confirm, this guardian consent will be withdrawn and any linked minor participant registration will be suspended.'),
  form('Confirm withdrawal',async f=>{
   if(!f.has('confirm'))throw new Error('Confirm that you want to withdraw consent.');
   await guardianFunction('withdrawal_confirm',{token,confirm:true},false);
   root.replaceChildren(panel('Guardian consent withdrawn',h('p',{},'The consent has been withdrawn and any linked participant eligibility has been suspended.')));
   return 'Guardian consent withdrawn.';
  },h('label',{class:'check'},h('input',{type:'checkbox',name:'confirm',required:true}),'I confirm that I want to withdraw this guardian consent.'))));
}
function guardianConfirmation(token:string){
 root.replaceChildren(panel('Parent or legal guardian consent',
  h('p',{},'You are confirming consent for a young person to participate in MUSITU Christmas Codefest. The secure link verifies control of this guardian email address; your affirmative consent is recorded now, and MUSITU will separately review your guardianship authority.'),
  form('Confirm guardian consent',async f=>{
   if(!f.has('authority')||!f.has('participation')||!f.has('privacy'))throw new Error('Confirm all three statements to continue.');
   await guardianFunction('verify',{token,authority_confirmed:true,participation_consent:true,privacy_notice_acknowledged:true,photo:f.has('photo'),video:f.has('video'),marketing:f.has('marketing')},false);
   root.replaceChildren(panel('Guardian consent recorded',h('p',{},'Your email and consent choices are recorded. MUSITU will independently review your guardianship authority. The participant cannot register until that review is complete and they provide their own assent.')));
   return 'Guardian consent recorded.';
  },
   h('label',{class:'check'},h('input',{type:'checkbox',name:'authority',required:true}),'I am this participant’s parent or legal guardian and have authority to give this consent.'),
   h('label',{class:'check'},h('input',{type:'checkbox',name:'participation',required:true}),'I consent to this young person taking part in MUSITU Christmas Codefest.'),
   h('p',{},'Read the ',h('a',{href:'privacy.html#children',target:'_blank',rel:'noopener'},'children’s privacy notice'),'.'),
   h('label',{class:'check'},h('input',{type:'checkbox',name:'privacy',required:true}),'I have read and acknowledge the children’s privacy notice.'),
   h('fieldset',{},h('legend',{},'Optional publicity permissions — all off unless you choose otherwise'),
    ...[['photo','Photographs'],['video','Video'],['marketing','Promotional use']].map(([name,label])=>h('label',{class:'check'},h('input',{type:'checkbox',name}),label)),
    h('p',{},'These choices are separate from participation and can be declined without affecting eligibility.')),
   h('p',{},'If you did not expect this request, close this page and contact ',support(),'.'))));
}
function minorRegistration(d:any){
 return panel('Participant assent and registration',
 h('p',{},'Your guardian contact has been verified and your guardian’s authority independently reviewed. Read the assent statement with your guardian before continuing.'),
 h('p',{},'I understand the event rules and code of conduct. I will treat others respectfully, protect private information, and ask an organiser for help if I feel unsafe. I understand that I may stop participating and ask for help at any time.'),
 form('I agree and register',f=>run(rpc('register',{...registrationArgs(f),p_age_attested:true,p_dob:text(f,'dob'),p_assent:f.has('assent'),p_assent_version:d.settings.participant_assent_version,p_terms_version:d.settings.terms_version}),'Your registration is complete.'),
 ...profileFields(d.profile),field('Date of birth',h('input',{type:'date',name:'dob',required:true,max:todayHarare()}),'Enter the same date of birth used in the guardian request.'),
 h('label',{class:'check'},h('input',{type:'checkbox',name:'assent',required:true}),'I have read and agree to the participant assent statement.'),
 h('label',{class:'check'},h('input',{type:'checkbox',required:true}),'I agree to the event terms, code of conduct and privacy notice.')));
}
const signOutRow=()=>h('div',{class:'row'},button('Sign out',async()=>{await signOut();signedOut();return 'Signed out.';},true));
function render(d:any){
 const leave=signOutRow();
 if(!d.profile||d.profile.status==='withdrawn'){
  if(d.guardian_consent_status==='guardian_consent_verified'){
   root.replaceChildren(d.registration_open?minorRegistration(d):panel('Registration',h('p',{},CLOSED,' Your guardian consent remains recorded; participant registration is not open yet. Questions: ',support())),leave);return;
  }
  const guardianRequestsOpen=d.settings?.guardian_consent_requests_open===true;
  root.replaceChildren((d.registration_open||guardianRequestsOpen)?eligibilityStart(d):panel('Registration',h('p',{},`Signed in as ${d.email}. ${CLOSED} Questions: `,support())),leave);return;
 }
 if(d.profile.status==='disqualified'){root.replaceChildren(panel('Registration status',h('p',{},'Your registration is disqualified. Contact ',support(),'.')),leave);return;}
 const s=d.settings;
 root.replaceChildren(panel('Registration status',h('p',{},`Registered as ${d.profile.display_name} (${d.email}).`)),
 panel('Teams and projects',h('p',{},'Team tools and project submission are not open yet.')),
 panel('Programme and deadlines',!timesConfirmed()&&h('p',{},'Times of day are provisional until the organiser confirms them.'),
 h('ul',{},h('li',{},`Event opens: ${harare(s.event_opens_at)}`),h('li',{},`Submissions close: ${harare(s.submissions_close_at)}`),h('li',{},`Results: ${harare(s.results_at)}`))),
 panel('Profile',form('Save profile',f=>run(rpc('update_profile',profileArgs(f)),'Profile saved.'),...profileFields(d.profile))),
 panel('Help and withdrawal',h('p',{},'Support: ',support(),'. ',h('a',{href:'faq.html'},'Read the FAQ')),
 button('Withdraw my registration',async()=>{if(!confirm('Withdraw from the event?'))return;return run(rpc('withdraw_registration'),'Your registration is withdrawn.');},true)),leave);
}
async function refresh(){render(await rpc('get_my_dashboard'));}
async function guardianFunction(action:string,body:Record<string,unknown>={},auth=true){
 const s=auth?await session():null;
 const headers:Record<string,string>={apikey:window.CODEFEST!.anonKey,'content-type':'application/json'};
 if(s)headers.authorization='Bearer '+s.access_token;
 const res=await fetch(window.CODEFEST!.supabaseUrl.replace(/\/$/,'')+'/functions/v1/guardian-consent',{method:'POST',headers,body:JSON.stringify({action,...body})});
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw new Error(data.error??'The request could not be processed.');
 return data;
}
function reviewerPanel(){
 root.replaceChildren(panel('Restricted safeguarding review',h('p',{},'Only accounts assigned the safeguarding_reviewer role in trusted app metadata can access this queue.'),
 button('Load pending reviews',async()=>{
  const result=await guardianFunction('queue');const items=result.items??[];const list=h('div',{});
  if(!items.length)list.append(h('p',{},'No pending guardian reviews.'));
  for(const item of items){
   list.append(form('Record review',async data=>{
    await guardianFunction('review',{consent_id:item.id,decision:text(data,'decision'),method:text(data,'method'),notes:text(data,'notes'),conflict_free_attestation:data.has('conflict_free_attestation')});return 'Review recorded.';
   },h('h3',{},'Guardian request'),h('p',{},'Participant: '+item.participant_email),h('p',{},'Guardian: '+item.guardian_name+' ('+item.guardian_email+')'),
   h('p',{},'Relationship: '+item.relationship+'. Contact verified: '+item.guardian_contact_verified_at),
   field('Decision',h('select',{name:'decision'},...options([['verified','Verify authority'],['rejected','Reject request']],''))),
   field('Verification method',h('select',{name:'method'},...options([['guardian_callback','Guardian callback'],['independent_channel','Independent channel'],['guardian_visible_meeting','Guardian-visible meeting'],['trusted_institutional_reference','Trusted institutional reference']],''))),
   h('p',{},'Before submitting, disclose any actual or perceived conflict and recuse yourself if one exists.'),
    h('label',{class:'check'},h('input',{type:'checkbox',name:'conflict_free_attestation',required:true}),'I confirm that I have no personal, family, financial or other conflict of interest in this review.'),
    field('Evidence and review notes (minimum 12 characters)',h('textarea',{name:'notes',required:true,minlength:12,maxlength:1000}))));
  }
  root.replaceChildren(panel('Pending guardian reviews',list),signOutRow());return 'Review queue loaded.';
 })),signOutRow());
}
async function start(){
 if(!configured()){root.replaceChildren(panel('Registration is not open yet',h('p',{},'The sign-in service has not been connected. Email ',support(),'.')));return;}
  const params=new URLSearchParams(location.search);
 const withdrawalToken=params.get('guardian_withdrawal_token');
 if(withdrawalToken){history.replaceState(null,'',location.pathname);guardianWithdrawalConfirmation(withdrawalToken);return;}
 const guardianToken=params.get('guardian_token');
 if(guardianToken){
  history.replaceState(null,'',location.pathname);
  guardianConfirmation(guardianToken);return;
 }
say('Loading…');await act(null,async()=>{
  try{await finishSignIn();}catch(e){signedOut();throw e;}
  if(!(await session())){signedOut();const [s]=await select('event_settings?select=registration_open,registration_opens_at,registration_closes_at');open=s.registration_open&&Date.now()>=Date.parse(s.registration_opens_at)&&Date.now()<=Date.parse(s.registration_closes_at);signedOut();say('');return;}
  try{tracks=(await select<{slug:string;name:string}>('tracks?select=slug,name&order=id')).map(t=>[t.slug,t.name]);const current=await session();const roles=(current?.user?.app_metadata?.codefest_roles??[]) as string[];if(new URLSearchParams(location.search).get('reviewer')==='1'&&Array.isArray(roles)&&roles.includes('safeguarding_reviewer')){reviewerPanel();say('');return;}await refresh();}
  catch(e){root.replaceChildren(panel('Your dashboard could not be loaded',button('Try again',async()=>{await start();})),signOutRow());throw e;}say('');
 });
}
void start();
