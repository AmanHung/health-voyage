import {useState,useRef} from 'react';
import {api,type Auth} from './api';
import {Button} from '@/components/ui/button';
import './admin-steps.css';

type Row={patientId:string;name:string;rank:number;steps:number};
type Report={month:string;current:string;months:string[];rows:Row[];gifts:(Row&{createdAt:string})[]};
const period=(m:string)=>m==='all'?'總排行':m.slice(0,4)+' 年 '+Number(m.slice(5))+' 月';
const score=(r:Row)=>r.steps.toLocaleString('zh-TW')+' 步';
const person=(r:Row)=>r.name+'（'+r.patientId.slice(0,8)+'）';

export function AdminSteps({auth,today}:{auth:Auth;today:string}){
  const [month,setMonth]=useState(today.slice(0,7));
  const [report,setReport]=useState<Report>();
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const pending=useRef(false);
  async function request(next:string,row?:Row){
    if(pending.current)return;
    if(row&&!window.confirm(period(next)+' 第 '+row.rank+' 名，'+person(row)+'，'+score(row)+'。\n'+
      (next===report?.current?'本月尚未結束，名次可能變動。\n':'')+'確認已核發小禮品？送出後無法取消。'))return;
    pending.current=true;
    setBusy(true);setMonth(next);setError('');setNotice('');
    try{
      const result=await api<Report>(auth,row?'admin.issueStepGift':'admin.stepReport',
        {month:next,patientId:row?.patientId,rank:row?.rank,steps:row?.steps});
      setReport(result);
      if(row)setNotice(row.name+' 的小禮品已核發。');
    }catch(e){setError(e instanceof Error?e.message:'讀取失敗，請重新整理。');}
    finally{pending.current=false;setBusy(false);}
  }
  const monthly=month!=='all';
  const issued=new Set(report?.gifts.map(g=>g.patientId));
  const months=Array.from(new Set([...(report?.months??[]),...(monthly?[month]:[])])).sort().reverse();
  return <details className="surface admin-tools admin-steps" onToggle={e=>{if(e.currentTarget.open)void request(month);}}>
    <summary>步數排行榜與小禮品核發</summary>
    <div className="steps-controls">
      <select aria-label="排行期間" value={month} disabled={busy} onChange={e=>void request(e.target.value)}>
        <option value="all">總排行（全部月份）</option>
        {months.map(m=><option key={m} value={m}>{period(m)}</option>)}
      </select>
      <Button variant="outline" disabled={busy} onClick={()=>void request(month)}>重新整理</Button>
    </div>
    {error?<p role="alert" className="prod-error">{error}</p>:busy&&!notice&&report?.month!==month?<p role="status">讀取中…</p>:report&&<>
      <p role="status">{busy?'更新中…':notice|| (monthly?'每月前三名可核發小禮品，同分並列。':'累計全部月份的步數。請切換到月排行核發小禮品。')}</p>
      {month===report.current&&<p>本月尚未結束，名次可能變動。</p>}
      {monthly&&report.gifts.length>0&&<section className="steps-receipts">
        <strong>已核發 {report.gifts.length} 人｜核發當時紀錄</strong>
        {report.gifts.map(g=><p key={g.patientId}>{person(g)} · 第 {g.rank} 名 · {score(g)}<br/>
          <small>{new Date(g.createdAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})}</small></p>)}
      </section>}
      {!report.rows.length?<p>這段期間沒有可列入排行的步數紀錄。</p>:
      <ol aria-label={period(month)+'步數排行'}>{report.rows.map((r,i)=>{
        const done=issued.has(r.patientId);
        const tied=report.rows[i-1]?.rank===r.rank||report.rows[i+1]?.rank===r.rank;
        return <li key={r.patientId}>
          <strong className={r.rank<=3?'steps-top':''}>{tied?'並列':''}第 {r.rank} 名</strong>
          <span>{r.name}<small>{r.patientId.slice(0,8)}</small></span>
          <b>{score(r)}</b>
          {monthly&&(done||r.rank<=3)&&<label><input type="checkbox" checked={done} disabled={busy||done}
            aria-label={person(r)+'核發小禮品'} onChange={()=>void request(month,r)}/>{done?'已核發':'核發小禮品'}</label>}
        </li>;
      })}</ol>}
    </>}
  </details>;
}
