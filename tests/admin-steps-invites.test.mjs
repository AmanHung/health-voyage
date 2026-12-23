import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {environment} from './helpers/google-environment.mjs';

const now='2026-12-23T01:00:00Z';
function login(e){
  const session=e.call('bootstrap',{sessionNonce:randomBytes(32).toString('hex')}).data.adminSession;
  assert.equal(session.until,Date.parse(now)+8*3600000);
  return {provider:'adminSession',token:session.token};
}
test('admin session survives Google expiry but ends at eight hours without renewal',()=>{
  const e=environment({now}),s=login(e);
  assert.equal(e.call('bootstrap',{}, {...s,token:'0'.repeat(128)}).ok,false);
  assert.equal(e.call('bootstrap',{sessionNonce:'a'.repeat(64)},s).ok,false);
  e.setNow('2026-12-23T08:59:59Z');
  assert.ok(e.call('admin.patients',{},s).ok);
  e.setNow('2026-12-23T09:00:00Z');
  assert.equal(e.call('admin.patients',{},s).ok,false);
});
test('logout revokes one session, role removal revokes remaining access',()=>{
  const e=environment({now}),s=login(e),other=login(e);
  assert.ok(e.call('admin.logout',{},s).ok);
  assert.equal(e.call('admin.patients',{},s).ok,false);
  assert.ok(e.call('admin.patients',{},other).ok);
  e.properties.set('ADMIN_ACCOUNTS',JSON.stringify({emails:[]}));
  assert.equal(e.call('admin.patients',{},other).ok,false);
});
test('renewal rotates only unbound patient code and rejects stale reissue, old code and reuse',()=>{
  const e=environment({now}),s=login(e);
  const old=e.call('admin.createPatient',{name:'測試補發',isTest:true,requestId:randomUUID()},s).data;
  const p={patientId:old.patient.id,previousVersion:null},line=e.auth('X','line');
  e.setNow('2026-12-23T03:00:00Z');
  const renew=(body=p,auth=s)=>e.call('admin.renewInvite',body,auth);
  assert.equal(renew(p,line).ok,false);
  const r=renew().data;
  assert.equal(r.patient.name,'測試補發');
  assert.equal(r.expiresAt,'2026-12-26T03:00:00.000Z');
  assert.notEqual(old.code,r.code);
  assert.equal(renew().ok,false);
  const bind=code=>e.call('bind',{code,nickname:'測試'},line);
  assert.equal(bind(old.code).ok,false);
  assert.ok(bind(r.code).ok);
  assert.equal(renew({...p,previousVersion:r.patient.inviteVersion}).ok,false);
});
function board(){
  const e=environment({now});
  const patients=['A','B','C','D','E'].map(k=>e.patient(k));
  const records=e.books.get(e.properties.get('RECORD_SHEET_ID')).getSheetByName('Records').rows;
  function step(i,value,date='2026-11-02',extra={}){
    const patientId=patients[i].id;
    records.push(['',patientId,date,'exercise','',JSON.stringify({patientId,date,kind:'exercise',mode:'steps',value,...extra})]);
  }
  step(0,10000);[900,800,700,700,500].forEach((v,i)=>step(i,v));
  step(4,1000,'2026-12-02');step(1,3200,'2026-11-03');step(1,3200,'2026-11-03',{deletedAt:now});
  step(2,1200,'2026-11-05',{mode:'minutes'});
  const month='2026-11';
  return {e,step,patients,read:(m=month)=>e.call('admin.stepReport',{month:m}).data,
    issue:(row,m=month)=>e.call('admin.issueStepGift',{month:m,...row})};
}
test('monthly and cumulative ranks use latest valid revisions, tied third, eligibility and admin only',()=>{
  const {read,e,patients}=board();
  assert.deepEqual(read().rows.map(r=>r.rank),[1,2,3,3,5]);
  assert.deepEqual(read('all').rows.map(r=>r.steps),[1500,900,800,700,700]);
  assert.equal(read('2026-12').rows.length,1);
  assert.equal(read('2027-01'),undefined);
  assert.equal(e.call('admin.stepReport',{month:'all'},patients[0].identity).ok,false);
  assert.ok(e.call('admin.leaderboard',{patientId:patients[0].id,enabled:false}).ok);
  assert.equal(read().rows[0].steps,800);
});
test('gift issuance rechecks rank, survives corrections, is idempotent and scoped by month',()=>{
  const {read,issue,step,e,patients}=board();
  const [first,,third,tied,last]=read().rows;
  assert.equal(issue(last).ok,false);
  assert.equal(issue(first,'all').ok,false);
  assert.equal(e.call('admin.issueStepGift',{month:'2026-11',...first},patients[0].identity).ok,false);
  assert.ok(issue(third).ok);assert.ok(issue(tied).ok);assert.ok(issue(tied).ok);
  step(0,10);
  assert.equal(issue(first).ok,false);
  assert.equal(read().gifts.length,2);
  assert.equal(read().gifts[0].rank,3);
  assert.equal(read('2026-12').gifts.length,0);
  assert.ok(issue(read('2026-12').rows[0],'2026-12').ok);
  assert.equal(read().gifts.length,2);
  assert.equal(read('all').gifts.length,0);
});
