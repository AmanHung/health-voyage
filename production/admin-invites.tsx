import {useState,useRef} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {api,type Auth,type AdminPatient} from './api';

type Invitation={code:string;expiresAt:string;patient:{id:string;name:string}};
export function AdminInvites({auth,patients,reload}:{auth:Auth;patients:AdminPatient[];reload:()=>Promise<void>}){
  const [name,setName]=useState(''),[id,setId]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [invite,setInvite]=useState<Invitation>();
  const requestId=useRef(crypto.randomUUID());
  const eligible=patients.filter(p=>!p.bound&&p.active&&!p.deletedAt);
  const selected=eligible.find(p=>p.id===id);
  function clear(){setInvite(undefined);setError('');}
  async function issue(p?:AdminPatient){
    if(busy)return;
    clear();
    if(p&&!window.confirm('確認為 '+p.name+'（'+p.id.slice(0,8)+'）重新產生邀請碼？原邀請碼將立即失效。'))return;
    setBusy(true);
    try{
      const r=p?await api<Invitation>(auth,'admin.renewInvite',{patientId:p.id,previousVersion:p.inviteVersion??null}):
        await api<Invitation>(auth,'admin.createPatient',{name,isTest:false,requestId:requestId.current});
      if(!r.code)throw new Error('個案已建立，請從未綁定個案重新產生邀請碼。');
      setInvite(r);
      if(!p){setName('');requestId.current=crypto.randomUUID();}
      setId('');
    }catch(e){setInvite(undefined);setError(e instanceof Error?e.message:'未能確認邀請碼，請重新整理名冊。');}
    try{await reload();}catch{setError(old=>old+' 名冊更新失敗，請重新整理。');}
    finally{setBusy(false);}
  }
  return <details className="admin-tools" onToggle={e=>{if(!e.currentTarget.open)clear();}}>
    <summary>新增個案／補發邀請碼</summary>
    <form className="prod-form" onSubmit={e=>{e.preventDefault();void issue();}}>
      <label>姓名<Input placeholder="請輸入個案姓名" disabled={busy} value={name} onChange={e=>{
        clear();setId('');setName(e.target.value);requestId.current=crypto.randomUUID();
      }} required maxLength={40}/></label>
      <Button type="submit" disabled={busy||!name.trim()}>建立一次性邀請碼</Button>
      <label>未綁定個案<select style={{width:'100%',minHeight:48,fontSize:17}} disabled={busy} value={selected?.id??''}
        onChange={e=>{clear();setName('');setId(e.target.value);}}>
        <option value="">請選擇要補發的個案</option>
        {eligible.map(p=><option key={p.id} value={p.id}>{p.name}（{p.id.slice(0,8)}）</option>)}
      </select></label>
      <Button type="button" variant="outline" disabled={busy||!selected} onClick={()=>selected&&void issue(selected)}>重新產生邀請碼</Button>
      {busy&&!invite&&<p role="status">處理中…</p>}
      {error&&<p role="alert" className="prod-error">{error}</p>}
      {invite&&<div role="status" className="prod-code">
        <strong>{invite.patient.name}（{invite.patient.id.slice(0,8)}）</strong><br/>
        <b style={{userSelect:'all'}}>{invite.code}</b><br/>
        <small>有效至 {new Date(invite.expiresAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false})}（臺灣時間）。僅可使用一次，請私下交給個案。</small>
      </div>}
    </form>
  </details>;
}
