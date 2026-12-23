import type {CareInbox,CareKind} from '../lib/care';
import type {ExerciseActivity,ExercisePhoto} from '../lib/exercise';
import type {HealthRewards} from '../lib/health-rewards';
import type {DoseReport} from '../lib/medication';
import {config} from './config';
export type Auth = {provider:'line'|'google'|'adminSession';token:string};
import type {ActivityGoal} from '../lib/activity-goal';
export type Profile = {id:string;nickname:string;avatar?:string;leaderboardEnabled?:boolean;participating:boolean;isTest:boolean;active:boolean;healthRewards?:HealthRewards;checkinDays?:string[];activityGoals?:ActivityGoal[]};
export type AdminPatient = Profile&{name:string;bound:boolean;inviteVersion?:string|null;shellTotal?:number;recordCounts?:Record<CareKind,number>;unseenCounts?:Record<CareKind,number>;deletedAt?:string|null;leaderboardVersion?:string|null;stateVersion?:string|null};
import type {MealInterview} from '../lib/meal-interview';
export type RecordItem = {id:string;patientId:string;date:string;kind:'exercise'|'meal'|'medicine';createdAt:string;hasImage:boolean;previousId?:string|null;deletedAt?:string|null;exerciseVersion?:number;activities?:ExerciseActivity[];exercisePhotos?:ExercisePhoto[];mode?:'steps'|'minutes'|'activities';value?:number;activity?:string;recognized?:number|null;period?:string;groups?:string[];eaten?:string;drink?:string;restrictedDiet?:boolean|null;mealDetails?:MealInterview;feedback?:string;status?:string;medicationDoses?:DoseReport[];medicationComplete?:boolean;medicationExpected?:number;medicationNoScheduled?:boolean};
export type Bootstrap = {adminSession?:{token:string;until:number};care?:CareInbox;role:'admin'|'patient'|'pharmacist';today:string;bound?:boolean;profile?:Profile;records?:RecordItem[];email?:string;patients?:{id:string;name:string}[]};
// Cross-origin simple POST: don't use no-cors/JSONP or put credentials in a URL.
// A blocked response is a failure, never interpreted as a successful write.
export async function api<T>(auth:Auth,action:string,payload:unknown={},signal?:AbortSignal):Promise<T> {
  const abort=new AbortController();const timer=setTimeout(()=>abort.abort(),action==='bootstrap'?30000:45000);
  const cancel=()=>abort.abort();signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
  try {
    const response=await fetch(config.apiUrl,{method:'POST',redirect:'follow',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({auth,action,payload}),signal:abort.signal});
    if(!response.ok)throw new Error('服務暫時無法使用，請稍後再試。');
    const result=await response.json();
    if(!result.ok)throw new Error(result.error||'儲存失敗，請再試一次。');
    return result.data;
  } catch(error) {
    if(error instanceof TypeError || (error as Error).name==='AbortError')throw new Error(action==='bootstrap'?'登入資料讀取逾時或網路中斷，請重試登入。':'未能確認儲存結果，請保留畫面並重試。');
    throw error;
  } finally {clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
}
