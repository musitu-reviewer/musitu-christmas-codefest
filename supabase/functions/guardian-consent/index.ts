import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { guardianRequestGate, stagingRequestGateEnabled } from "../_shared/guardian-request-gate.mjs";
import { siteOriginFromUrl } from "../_shared/site-origin.mjs";

const configuredSiteUrl=Deno.env.get("SITE_URL")??"";
const corsHeaders={"access-control-allow-origin":siteOriginFromUrl(configuredSiteUrl),"access-control-allow-headers":"authorization, apikey, content-type, x-client-info","access-control-allow-methods":"POST, OPTIONS","content-type":"application/json"};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:corsHeaders});
const defaultKey=(raw:string|undefined)=>{if(!raw)return undefined;try{const parsed=JSON.parse(raw);if(typeof parsed==='string')return parsed;if(parsed&&typeof parsed==='object')return parsed.default??Object.values(parsed).find(v=>typeof v==='string');}catch{return undefined;}return undefined;};
const hex=(b:Uint8Array)=>Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
const token=()=>{const b=new Uint8Array(32);crypto.getRandomValues(b);return hex(b);};
const digest=async(s:string)=>hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))));
const emailRE=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:corsHeaders});
 if(req.method!=="POST")return reply(405,{error:"method_not_allowed"});
 const url=Deno.env.get("SUPABASE_URL"), anon=Deno.env.get("SUPABASE_ANON_KEY")??defaultKey(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")), service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??defaultKey(Deno.env.get("SUPABASE_SECRET_KEYS"));
 const resend=Deno.env.get("RESEND_API_KEY"), from=Deno.env.get("GUARDIAN_FROM_EMAIL"), site=Deno.env.get("SITE_URL");
 if(!url||!anon||!service||!resend||!from||!site)return reply(503,{error:"service_not_configured"});
 const authorization=req.headers.get("authorization")??"";
 const tokenBearer=authorization.replace(/^Bearer\s+/i,"");
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const caller=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const body=await req.json().catch(()=>null);
 if(!body||typeof body.action!=="string")return reply(400,{error:"invalid_request"});
 const send=async(to:string,subject:string,html:string)=>{
  const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"authorization":`Bearer ${resend}`,"content-type":"application/json"},body:JSON.stringify({from,to,subject,html})});
  if(!r.ok)throw new Error("email_delivery_failed");
 };
 try{
  if(body.action==="withdrawal_confirm"){
   if(body.confirm!==true||typeof body.token!=="string"||body.token.length!==64)return reply(400,{error:"invalid_verification_token"});
   const {data,error}=await admin.rpc("guardian_confirm_withdrawal",{p_token:body.token});
   if(error)throw error;
   return reply(200,{status:data?.status??"guardian_consent_withdrawn",eligibility_revoked:data?.eligibility_revoked===true});
  }
  if(body.action==="verify"){
   if(typeof body.token!=="string"||body.token.length!==64)return reply(400,{error:"invalid_verification_token"});
   if(body.authority_confirmed!==true||body.participation_consent!==true||body.privacy_notice_acknowledged!==true)return reply(400,{error:"guardian_consent_required"});
   const {data,error}=await admin.rpc("guardian_confirm_contact",{p_token:body.token,p_authority_confirmed:true,p_participation_consent:true,p_privacy_notice_acknowledged:true,p_photo:body.photo===true,p_video:body.video===true,p_marketing:body.marketing===true});
   if(error)throw error;
   return reply(200,{status:data?.status??"guardian_verification_required",next_step:"independent_human_guardianship_review"});
  }
  const {data:userData,error:userError}=await caller.auth.getUser(tokenBearer);
  if(userError||!userData.user)return reply(401,{error:"not_signed_in"});
  const user=userData.user;
  if(body.action==="request"){
   const participant=(user.email??"").toLowerCase();
   if(!participant||participant!==(String(body.participant_email??"").toLowerCase()))return reply(403,{error:"participant_email_mismatch"});
   let projectRef:string|undefined;
   try {
    const host=new URL(url).hostname;
    const suffix=".supabase.co";
    const candidate=host.endsWith(suffix)?host.slice(0,-suffix.length):"";
    if(/^[a-z0-9]{20}$/.test(candidate))projectRef=candidate;
   } catch { projectRef=undefined; }
   const stagingTestEnabled=Deno.env.get("GUARDIAN_CONSENT_STAGING_TEST_ENABLED");
   const readStagingGate=stagingRequestGateEnabled({projectRef,stagingTestEnabled});
   const settingsFields=readStagingGate
    ?"registration_open,registration_opens_at,registration_closes_at,guardian_consent_requests_open"
    :"registration_open,registration_opens_at,registration_closes_at";
   const {data:settings,error:settingsError}=await admin.from("event_settings")
    .select(settingsFields).eq("id",true).maybeSingle();
   if(settingsError||!settings)return reply(403,{error:"registration_closed"});
   const now=Date.now();
   const registrationOpen=settings.registration_open===true
    && Number.isFinite(Date.parse(settings.registration_opens_at))
    && Number.isFinite(Date.parse(settings.registration_closes_at))
    && now>=Date.parse(settings.registration_opens_at)
    && now<=Date.parse(settings.registration_closes_at);
   if(!guardianRequestGate({
    projectRef,
    registrationOpen,
    guardianRequestsOpen:readStagingGate&&settings.guardian_consent_requests_open===true,
    stagingTestEnabled,
   }))return reply(403,{error:"registration_closed"});
   const guardian=String(body.guardian_email??"").trim().toLowerCase();
   if(!emailRE.test(guardian)||guardian===participant)return reply(400,{error:"invalid_guardian_contact"});
   const raw=token();
   const key=await digest(participant+"|"+(req.headers.get("cf-connecting-ip")??req.headers.get("x-real-ip")??"unknown"));
   const {data,error}=await admin.rpc("guardian_consent_start",{
    p_participant_email:participant,p_participant_date_of_birth:body.participant_date_of_birth,
    p_guardian_name:body.guardian_name,p_guardian_email:guardian,p_guardian_phone:body.guardian_phone??null,
    p_relationship:body.relationship,p_authority_confirmed:body.authority_confirmed===true,
    p_participation_consent:body.participation_consent===true,p_privacy_notice_acknowledged:body.privacy_notice_acknowledged===true,
    p_consent_version:body.consent_version,p_privacy_version:body.privacy_version,
    p_photo:false,p_video:false,p_marketing:false,
    p_token:raw,p_rate_limit_key:key
   });
   if(error)throw error;
   if(data?.rate_limited===true)return reply(429,{error:"rate_limited"});
   const withdrawalRaw=token();
   const rate2=await digest(participant+"|withdrawal|"+(req.headers.get("cf-connecting-ip")??req.headers.get("x-real-ip")??"unknown"));
   const withdrawal=await admin.rpc("guardian_withdrawal_start",{p_id:data.request_id,p_email:guardian,p_token:withdrawalRaw,p_rate_key:rate2});
   if(withdrawal.error||withdrawal.data?.rate_limited===true){
    const cleanup=await admin.rpc("guardian_consent_delivery_failed",{p_id:data.request_id});
    if(cleanup.error)console.error("guardian request preparation recovery failed");
    return reply(withdrawal.data?.rate_limited===true?429:502,{error:withdrawal.data?.rate_limited===true?"rate_limited":"request_preparation_failed"});
   }
   const link=`${site.replace(/\/$/,"")}/app.html?guardian_token=${encodeURIComponent(raw)}`;
   const withdrawalLink=`${site.replace(/\/$/,"")}/app.html?guardian_withdrawal_token=${encodeURIComponent(withdrawalRaw)}`;
   try{
    await send(guardian,"MUSITU Christmas Codefest — guardian consent request",
     `<p>A request has been made for a young person to participate in MUSITU Christmas Codefest.</p><p>Open the secure link to verify this email address and personally confirm or decline guardian consent. MUSITU will independently review guardianship authority.</p><p><a href="${link}">Review and confirm guardian consent</a></p><p>You may withdraw consent at any time using this separate single-use link: <a href="${withdrawalLink}">Withdraw guardian consent</a>.</p><p>Both links expire in 24 hours. If you did not expect this message, ignore it and contact support@mftintelligence.com.</p>`);
   }catch{
    const cleanup=await admin.rpc("guardian_consent_delivery_failed",{p_id:data.request_id});
    if(cleanup.error)console.error("guardian email delivery recovery failed");
    return reply(502,{error:"email_delivery_failed"});
   }
   return reply(202,{status:"guardian_consent_pending",message:"Verification email sent."});
  }
  const roles=(user.app_metadata?.codefest_roles??[]) as string[];
  if(!Array.isArray(roles)||!roles.includes("safeguarding_reviewer"))return reply(403,{error:"reviewer_access_required"});
  if(body.action==="queue"){
   const {data,error}=await admin.rpc("guardian_review_queue");
   if(error)throw error;
   return reply(200,{items:data??[]});
  }
  if(body.action==="review"){
   if(typeof body.consent_id!=="string"||!["verified","rejected"].includes(body.decision)||
     !["guardian_callback","independent_channel","guardian_visible_meeting","trusted_institutional_reference"].includes(body.method)||
     typeof body.notes!=="string"||body.notes.trim().length<12||body.notes.length>1000||
     body.conflict_free_attestation!==true)return reply(400,{error:"invalid_guardian_review",message:"You must affirm that you have no personal, family, financial or other conflict of interest before reviewing this request."});
   const {data:items,error:queueError}=await admin.rpc("guardian_review_queue");
   if(queueError)throw queueError;
   const item=(items??[]).find((x:any)=>x.id===body.consent_id);
   if(!item)return reply(404,{error:"guardian_verification_required"});
   const reviewerEmail=(user.email??"").toLowerCase();
   if(item.participant_email.toLowerCase()===reviewerEmail||item.guardian_email.toLowerCase()===reviewerEmail)return reply(403,{error:"reviewer_conflict_of_interest"});
   const {error}=await admin.rpc("guardian_consent_review",{p_consent_id:body.consent_id,p_decision:body.decision,p_method:body.method,p_notes:body.notes,p_reviewer_id:user.id,p_conflict_free_attestation:body.conflict_free_attestation});
   if(error)throw error;
   return reply(200,{status:body.decision==="verified"?"guardian_consent_verified":"guardian_consent_rejected"});
  }
  return reply(400,{error:"invalid_request"});
 }catch(e){
  const message=String((e as Error)?.message??"");
  if(message.includes("email_delivery_failed"))return reply(502,{error:"email_delivery_failed"});
  if(message.includes("guardian_request_exists"))return reply(409,{error:"guardian_request_exists"});
  if(message.includes("rate_limited"))return reply(429,{error:"rate_limited"});
  if(message.includes("guardian_consent_required"))return reply(400,{error:"guardian_consent_required"});
  if(message.includes("registration_closed"))return reply(403,{error:"registration_closed"});
  console.error("guardian-consent request failed",message.slice(0,160));
  return reply(400,{error:"request_not_processed"});
 }
});
