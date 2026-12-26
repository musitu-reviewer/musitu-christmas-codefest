import test from 'node:test';
import assert from 'node:assert/strict';
import { guardianRequestGate, stagingRequestGateEnabled } from '../../supabase/functions/_shared/guardian-request-gate.mjs';
import { siteOriginFromUrl } from '../../supabase/functions/_shared/site-origin.mjs';

const staging='xsafidbgrjkkxwzddysc';

test('normal registration is allowed without the staging secret',()=>{
 assert.equal(guardianRequestGate({projectRef:staging,registrationOpen:true,guardianRequestsOpen:false,stagingTestEnabled:undefined}),true);
});
test('closed registration with guardian requests disabled is denied',()=>{
 assert.equal(guardianRequestGate({projectRef:staging,registrationOpen:false,guardianRequestsOpen:false,stagingTestEnabled:'true'}),false);
});
test('closed registration is allowed only with the exact staging project and secret',()=>{
 assert.equal(guardianRequestGate({projectRef:staging,registrationOpen:false,guardianRequestsOpen:true,stagingTestEnabled:'true'}),true);
});
test('closed registration is denied when the staging secret is absent or false',()=>{
 for(const value of [undefined,'false','TRUE','1']) assert.equal(guardianRequestGate({projectRef:staging,registrationOpen:false,guardianRequestsOpen:true,stagingTestEnabled:value}),false);
});
test('closed registration is denied on any other project',()=>{
 assert.equal(guardianRequestGate({projectRef:'production-project-ref',registrationOpen:false,guardianRequestsOpen:true,stagingTestEnabled:'true'}),false);
});
test('malformed or unrecognized project references are denied',()=>{
 for(const projectRef of [undefined,'','https://supabase.com','xsafidbgrjkkxwzddysc.evil.example']) assert.equal(guardianRequestGate({projectRef,registrationOpen:false,guardianRequestsOpen:true,stagingTestEnabled:'true'}),false);
});

test('the staging-only event setting is queried only on the exact staging project with its secret',()=>{
 assert.equal(stagingRequestGateEnabled({projectRef:staging,stagingTestEnabled:'true'}),true);
 assert.equal(stagingRequestGateEnabled({projectRef:'aljommjuvlpohowpmuuh',stagingTestEnabled:'true'}),false);
 assert.equal(stagingRequestGateEnabled({projectRef:staging,stagingTestEnabled:'false'}),false);
});

test('CORS uses the site origin and strips the configured path',()=>{
 assert.equal(siteOriginFromUrl('https://events.mftintelligence.com/codefest'),'https://events.mftintelligence.com');
});
test('CORS preserves a non-default port but not a path or query',()=>{
 assert.equal(siteOriginFromUrl('https://preview.example.test:8443/codefest/app?x=1'),'https://preview.example.test:8443');
});
test('invalid or non-web site URLs fail closed to an empty CORS origin',()=>{
 for(const value of ['', '/codefest', 'javascript:alert(1)', 'not a URL']) assert.equal(siteOriginFromUrl(value),'');
});
