import {useEffect,useState} from 'react';
import './admin.css';

type AdminUser={id:string;email:string;phone:string;displayName:string;avatarUrl:string;isActive:boolean;coinBalance:number;diamondBalance:number;accountKind:'human'|'ai'|'virtual'|'official';createdAt:string|null};
type Staff={id:string;name:string;email:string;permissions:string[];isActive:boolean;createdAt?:string};
type GuestAccount={id:string;displayName:string;isActive:boolean;expiresAt:string|null;createdAt:string|null;balance:number};
type Permission='overview:view'|'users:view'|'users:ban'|'users:unban'|'users:delete'|'coins:adjust'|'verification:view'|'verification:review'|'reports:view'|'reports:review'|'gifts:view'|'gifts:manage'|'rewards:view'|'rewards:manage'|'support:view'|'support:reply'|'support:manage'|'agents:view'|'agents:manage'|'withdrawals:view'|'withdrawals:review'|'withdrawals:manage'|'platform:view'|'platform:manage'|'audit:view'|'analytics:view'|'ads:view'|'ads:manage'|'catalog:view'|'catalog:manage'|'payments:view'|'payments:manage'|'payments:review';
type UserReport={id:string;reporterId:string;reporterName:string;targetUserId:string;targetName:string;targetActive:boolean;reason:string;details:string;status:string;createdAt:string|null};
type LiveRoomAdmin={id:string;hostId:string;hostName:string;hostActive:boolean;title:string;category:string;status:string;viewerCount:number;startedAt:string|null};
type LiveReportAdmin={id:string;roomId:string;reporterId:string;reporterName:string;hostId:string;hostName:string;reason:string;status:string;createdAt:string|null};
type LiveParticipantAdmin={id:string;name:string;accountType:string;active:boolean;joinedAt:string|null};
type VerificationRequest={id:string;displayName:string;email:string;phone:string;status:string;submittedAt:string|null;reviewedAt:string|null;reviewNote:string};

type GuestPermission=
 'discover'|'randoms'|'profileViewing'|'search'|'follow'|'chat'|
 'audioCalls'|'videoCalls'|'liveViewing'|'liveHosting'|'gifts'|
 'coins'|'profileEditing'|'imageUploads';

type GuestSettings={
 guestEnabled:boolean;
 permissions:Record<GuestPermission,boolean>;
 sessionDurationMinutes:number;
 maxProfilesPerDay:number;
 maxMessagesPerMinute:number;
 maxMessagesPerDay:number;
 maxRequestsPerMinute:number;
 upgradeEnabled:boolean;
};

const DEFAULT_GUEST_SETTINGS:GuestSettings={
 guestEnabled:false,
 permissions:{
  discover:false,randoms:false,profileViewing:false,search:false,
  follow:false,chat:false,audioCalls:false,videoCalls:false,
  liveViewing:false,liveHosting:false,gifts:false,coins:false,
  profileEditing:false,imageUploads:false
 },
 sessionDurationMinutes:60,
 maxProfilesPerDay:100,
 maxMessagesPerMinute:10,
 maxMessagesPerDay:100,
 maxRequestsPerMinute:60,
 upgradeEnabled:false
};

const GUEST_PERMISSION_LABELS:{id:GuestPermission;label:string;description:string}[]=[
 {id:'discover',label:'Discover',description:'Browse the Discover feed'},
 {id:'randoms',label:'Randoms',description:'Use Random matching'},
 {id:'profileViewing',label:'Profile viewing',description:'Open other users profiles'},
 {id:'search',label:'Search',description:'Search for users'},
 {id:'follow',label:'Follow',description:'Allow Guests to follow and unfollow full accounts'},
 {id:'chat',label:'Chat',description:'Send and receive chat messages'},
 {id:'audioCalls',label:'Audio calls',description:'Allow audio calls when the calling service is available'},
 {id:'videoCalls',label:'Video calls',description:'Allow video calls when the calling service is available'},
 {id:'liveViewing',label:'Live viewing',description:'Allow watching when live streaming is available'},
 {id:'liveHosting',label:'Live hosting',description:'Allow hosting when live streaming is available'},
 {id:'gifts',label:'Virtual gifts',description:'Allow Guests to send virtual gifts to full accounts'},
 {id:'coins',label:'Guest coins',description:'Allow access to the separate Guest wallet and spend Guest coins'},
 {id:'profileEditing',label:'Profile editing',description:'Edit Guest profile information'},
 {id:'imageUploads',label:'Image uploads',description:'Upload profile images'}
];

const API='/api/admin';
const PERMISSIONS:{id:Permission;label:string;description:string}[]=[
 {id:'overview:view',label:'View Overview',description:'View platform statistics'},
 {id:'users:view',label:'View Users',description:'Search and view user accounts'},
 {id:'users:ban',label:'Ban Users',description:'Temporarily or permanently ban users'},
 {id:'users:unban',label:'Unban Users',description:'Restore banned user accounts'},
 {id:'users:delete',label:'Delete Users',description:'Permanently delete user accounts'},
 {id:'coins:adjust',label:'Adjust Coins',description:'Add or deduct user coins'},
 {id:'verification:view',label:'View verification requests',description:'View submitted identity verification photos and statuses'},
 {id:'verification:review',label:'Review verification requests',description:'Approve or reject profile verification'},
 {id:'reports:view',label:'View user reports',description:'Review submitted user safety reports'},
 {id:'reports:review',label:'Moderate reported users',description:'Resolve reports and apply moderation actions'},
 {id:'gifts:view',label:'View gift catalog',description:'View configured virtual gifts and coin prices'},
 {id:'gifts:manage',label:'Manage gifts',description:'Create, edit, price and activate virtual gifts'},
 {id:'rewards:view',label:'View reward settings',description:'View platform reward amounts'},
 {id:'rewards:manage',label:'Manage rewards',description:'Configure daily, streak, referral and OTP rewards'},
 {id:'support:view',label:'View support tickets',description:'Read customer support conversations'},
 {id:'support:reply',label:'Reply to support tickets',description:'Send replies to customers'},
 {id:'support:manage',label:'Manage support tickets',description:'Change ticket status and close requests'},
 {id:'agents:view',label:'View Agents',description:'View Agent applications and referral statistics'},
 {id:'agents:manage',label:'Manage Agents',description:'Approve, reject, suspend Agents and set commission rates'},
 {id:'withdrawals:view',label:'View withdrawals',description:'View user withdrawal requests and payout details'},
 {id:'withdrawals:review',label:'Review withdrawals',description:'Approve, reject or mark withdrawals paid'},
 {id:'withdrawals:manage',label:'Manage withdrawal settings',description:'Configure eligibility, fees and withdrawal limits'},
 {id:'platform:view',label:'View platform settings',description:'View global app and website module settings'},
 {id:'platform:manage',label:'Manage platform settings',description:'Enable or disable modules and maintenance mode'},
 {id:'audit:view',label:'View audit logs',description:'Review Admin and Staff security-sensitive actions'},
 {id:'analytics:view',label:'View analytics',description:'View platform usage and coin activity metrics'},
 {id:'ads:view',label:'View advertisements',description:'View ad campaigns and performance counters'},
 {id:'ads:manage',label:'Manage advertisements',description:'Create, schedule and activate ad campaigns'},
 {id:'catalog:view',label:'View Discover catalog',description:'View all published and hidden Apps, Websites and Tools'},
 {id:'catalog:manage',label:'Manage Discover catalog',description:'Create, edit, publish and hide catalog listings'},
 {id:'payments:view',label:'View payment requests',description:'View manual BDT recharge requests'},
 {id:'payments:manage',label:'Manage payment settings',description:'Configure manual BDT recharge limits and conversion'},
 {id:'payments:review',label:'Review payment requests',description:'Approve or reject manual BDT recharge requests'}
];

export default function Admin(){
 const [token,setToken]=useState(()=>sessionStorage.getItem('discover_admin_token')||'');
 const [role,setRole]=useState<'admin'|'staff'>(()=>(sessionStorage.getItem('discover_admin_role') as 'admin'|'staff')||'admin');
 const [permissions,setPermissions]=useState<string[]>(()=>{try{return JSON.parse(sessionStorage.getItem('discover_admin_permissions')||'["*"]');}catch{return ['*'];}});
 const [loginMode,setLoginMode]=useState<'admin'|'staff'>('admin');
 const [email,setEmail]=useState(''),[password,setPassword]=useState('');
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [section,setSection]=useState<'overview'|'users'|'staff'|'guest'|'verification'|'reports'|'live'|'gifts'|'rewards'|'support'|'agents'|'withdrawals'|'platform'|'audit'|'analytics'|'ads'|'catalog'|'payments'>('overview');
 const [guestSettings,setGuestSettings]=useState<GuestSettings>(DEFAULT_GUEST_SETTINGS);
 const [guestBusy,setGuestBusy]=useState(false);
 const [guestAccounts,setGuestAccounts]=useState<GuestAccount[]>([]);
 const [guestWalletId,setGuestWalletId]=useState(''),[guestCoinAmount,setGuestCoinAmount]=useState(''),[guestCoinReason,setGuestCoinReason]=useState(''),[guestCoinKey,setGuestCoinKey]=useState(''),[guestCoinBusy,setGuestCoinBusy]=useState(false);
 const [stats,setStats]=useState({totalUsers:0,activeUsers:0,bannedUsers:0});
 const [opsHealth,setOpsHealth]=useState({status:'unknown',database:'unknown',uptimeSeconds:0,nodeVersion:'',memoryMb:{rss:0,heapUsed:0,heapTotal:0},integrations:{liveKitConfigured:false,binancePayConfigured:false,binancePayEnabled:false,payoutEncryptionConfigured:false}});
 const [users,setUsers]=useState<AdminUser[]>([]);
 const [verificationRequests,setVerificationRequests]=useState<VerificationRequest[]>([]);
 const [reports,setReports]=useState<UserReport[]>([]);
 const [liveRooms,setLiveRooms]=useState<LiveRoomAdmin[]>([]),[liveReports,setLiveReports]=useState<LiveReportAdmin[]>([]),[liveBusy,setLiveBusy]=useState(''),[liveSelectedRoom,setLiveSelectedRoom]=useState(''),[liveParticipants,setLiveParticipants]=useState<LiveParticipantAdmin[]>([]),[liveMediaAvailable,setLiveMediaAvailable]=useState(false);
 const [liveEventsAdmin,setLiveEventsAdmin]=useState<{id:string;hostId:string;hostName:string;contact:string;title:string;category:string;description:string;scheduledAt:string;status:string;roomId:string|null;startedAt:string|null}[]>([]);
 const [agents,setAgents]=useState<{id:string;userId:string;name:string;contact:string;status:string;code:string;commissionRate:number;referralCount:number;commissionBalance:number;applicationMessage:string;reviewNote:string}[]>([]),[agentBusy,setAgentBusy]=useState(''),[agentHistoryId,setAgentHistoryId]=useState(''),[agentHistory,setAgentHistory]=useState<{id:string;amount:number;balanceAfter:number;reason:string;source:string;referenceId:string;status:string;createdAt:string|null}[]>([]);
 const [paymentSettings,setPaymentSettings]=useState({manualBdtEnabled:false,coinsPerBdt:1,minimumBdt:50,maximumBdt:50000,methods:['bkash','nagad','bank'],instructions:'',binancePayEnabled:false,binancePayCoinsPerUsdt:100,binancePayMinimumUsdt:1,binancePayMaximumUsdt:1000,binancePaySupportedCurrencies:['USDT','USDC','BNB','BTC']}),[rechargeRequests,setRechargeRequests]=useState<{id:string;userId:string;userName:string;contact:string;method:string;amountBdt:number;coinsCredited:number;senderAccount:string;transactionReference:string;status:string;reviewNote:string;createdAt:string|null}[]>([]),[paymentBusy,setPaymentBusy]=useState(false),[paymentActionBusy,setPaymentActionBusy]=useState('');
 const [binancePayOrders,setBinancePayOrders]=useState<{id:string;userId:string;userName:string;contact:string;merchantTradeNo:string;amountUsdt:number;coinsToCredit:number;status:string;transactionId:string;createdAt:string|null;paidAt:string|null}[]>([]);
 const [catalogListings,setCatalogListings]=useState<{id:string;title:string;slug:string;description:string;category:string;targetUrl:string;imageUrl:string;tags:string[];active:boolean;sortOrder:number}[]>([]),[catalogDraft,setCatalogDraft]=useState({title:'',slug:'',description:'',category:'app',targetUrl:'',imageUrl:'',tags:'',sortOrder:0}),[catalogBusy,setCatalogBusy]=useState(false);
 const [ads,setAds]=useState<{id:string;title:string;body:string;imageUrl:string;targetUrl:string;placement:string;active:boolean;priority:number;impressions:number;clicks:number}[]>([]),[adDraft,setAdDraft]=useState({title:'',body:'',imageUrl:'',targetUrl:'',placement:'discover',priority:0}),[adsBusy,setAdsBusy]=useState(false);
 const [analytics,setAnalytics]=useState({totalUsers:0,activeUsers:0,bannedUsers:0,totalCoinBalance:0,coinsCredited:0,coinsDebited:0,coinTransactions:0,pendingWithdrawals:0,paidWithdrawals:0,pendingSupportTickets:0,approvedAgents:0,pendingAgents:0,giftsSent:0,newUsers7d:0});
 const [auditLogs,setAuditLogs]=useState<{id:string;actorType:string;actorId:string;action:string;targetId:string;statusCode:number;details:Record<string,unknown>;createdAt:string|null}[]>([]);
 const [platformSettings,setPlatformSettings]=useState({discoverEnabled:true,randomsEnabled:true,chatEnabled:true,walletEnabled:true,liveEnabled:false,supportEnabled:true,maintenanceMode:false,maintenanceMessage:'Discover is temporarily under maintenance.'}),[platformBusy,setPlatformBusy]=useState(false);
 const [withdrawalSettings,setWithdrawalSettings]=useState({withdrawalsEnabled:false,minimumCoins:1000,maximumCoins:100000,feePercent:0,requireVerifiedProfile:false,minimumAccountAgeDays:0,minimumReferralCount:0}),[withdrawalRequests,setWithdrawalRequests]=useState<{id:string;userId:string;userName:string;contact:string;amount:number;feeCoins:number;netCoins:number;payoutMethod:string;payoutAccount:string;status:string;reviewNote:string;createdAt:string|null}[]>([]),[withdrawalBusy,setWithdrawalBusy]=useState(false),[withdrawalActionBusy,setWithdrawalActionBusy]=useState('');
 const [agentAdjustments,setAgentAdjustments]=useState<Record<string,{amount:string;reason:string}>>({}),[agentCommissionBusy,setAgentCommissionBusy]=useState('');
 const [supportTickets,setSupportTickets]=useState<{id:string;userId:string;userName:string;contact:string;subject:string;category:string;status:string;assignedTo:string;assigneeName:string;createdAt:string|null;lastMessageAt:string|null}[]>([]),[supportSelected,setSupportSelected]=useState<any>(null),[supportMessages,setSupportMessages]=useState<{id:string;senderType:string;text:string;createdAt:string|null}[]>([]),[supportReply,setSupportReply]=useState(''),[supportBusy,setSupportBusy]=useState(false),[supportStatus,setSupportStatus]=useState('open'),[supportAssignee,setSupportAssignee]=useState(''),[supportStaff,setSupportStaff]=useState<Staff[]>([]);
 const [giftItems,setGiftItems]=useState<{id:string;name:string;emoji:string;coinCost:number;active:boolean}[]>([]),[giftBusy,setGiftBusy]=useState(false),[giftSettings,setGiftSettings]=useState({recipientDiamondSharePercent:0}),[giftSettingsBusy,setGiftSettingsBusy]=useState(false);
 const [rewardSettings,setRewardSettings]=useState({dailyBaseCoins:10,weeklyStreakBonusCoins:20,referralSignupBonusCoins:5,otpVerificationBonusCoins:20}),[rewardBusy,setRewardBusy]=useState(false);
 const [reportBusy,setReportBusy]=useState('');
 const [verificationNotes,setVerificationNotes]=useState<Record<string,string>>({});
 const [verificationBusy,setVerificationBusy]=useState('');
 const [query,setQuery]=useState('');
 const [banId,setBanId]=useState('');
 const [deleteUser,setDeleteUser]=useState<AdminUser|null>(null);
 const [deleteConfirm,setDeleteConfirm]=useState('');
 const [deleteBusy,setDeleteBusy]=useState(false);
 const [banMinutes,setBanMinutes]=useState('1440');
 const [banReason,setBanReason]=useState('');
 const [coinId,setCoinId]=useState(''),[coinAmount,setCoinAmount]=useState(''),[coinReason,setCoinReason]=useState(''),[coinKey,setCoinKey]=useState(''),[coinBusy,setCoinBusy]=useState(false);
 const [diamondId,setDiamondId]=useState(''),[diamondAmount,setDiamondAmount]=useState(''),[diamondReason,setDiamondReason]=useState(''),[diamondKey,setDiamondKey]=useState(''),[diamondBusy,setDiamondBusy]=useState(false);
 const [virtualModal,setVirtualModal]=useState(false),[virtualName,setVirtualName]=useState(''),[virtualKind,setVirtualKind]=useState('ai'),[virtualBio,setVirtualBio]=useState(''),[virtualBusy,setVirtualBusy]=useState(false);
 const [staff,setStaff]=useState<Staff[]>([]);
 const [staffModal,setStaffModal]=useState(false);
 const [editingStaff,setEditingStaff]=useState<Staff|null>(null);
 const [staffName,setStaffName]=useState(''),[staffEmail,setStaffEmail]=useState(''),[staffPassword,setStaffPassword]=useState('');
 const [staffPermissions,setStaffPermissions]=useState<string[]>([]);
 const [staffActive,setStaffActive]=useState(true);
 const [staffBusy,setStaffBusy]=useState(false);

 const can=(permission:string)=>role==='admin'||permissions.includes('*')||permissions.includes(permission);
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};

 async function request(path:string,init:RequestInit={}){
  const r=await fetch(API+path,{...init,headers:{...headers,...(init.headers||{})}});
  const d=await r.json();
  if(!r.ok)throw new Error(d.error||'Request failed');
  return d;
 }

 async function adjustAgentCommission(agent:typeof agents[number]){const adjustment=agentAdjustments[agent.id];if(!adjustment?.amount||!adjustment.reason.trim())return;setAgentCommissionBusy(agent.id);setError('');try{await request('/agents/'+agent.id+'/commission',{method:'POST',body:JSON.stringify({amount:Number(adjustment.amount),reason:adjustment.reason,idempotencyKey:crypto.randomUUID()})});setAgentAdjustments(old=>({...old,[agent.id]:{amount:'',reason:''}}));const d=await request('/agents');setAgents(d.agents||[]);}catch(e){setError(e instanceof Error?e.message:'Could not adjust Agent commission');}finally{setAgentCommissionBusy('');}}
 async function savePaymentSettings(){setPaymentBusy(true);setError('');try{const d=await request('/payments/settings',{method:'PUT',body:JSON.stringify(paymentSettings)});setPaymentSettings(d.settings||paymentSettings);}catch(e){setError(e instanceof Error?e.message:'Could not save payment settings');}finally{setPaymentBusy(false);}}
 async function reviewRecharge(id:string,status:string){setPaymentActionBusy(id);setError('');try{await request('/payments/recharges/'+id,{method:'PATCH',body:JSON.stringify({status})});const d=await request('/payments/recharges?status=all');setRechargeRequests(d.requests||[]);}catch(e){setError(e instanceof Error?e.message:'Could not review recharge');}finally{setPaymentActionBusy('');}}
 async function createCatalogListing(e:React.FormEvent){e.preventDefault();setCatalogBusy(true);setError('');try{await request('/catalog',{method:'POST',body:JSON.stringify({...catalogDraft,tags:catalogDraft.tags.split(',').map(x=>x.trim()).filter(Boolean)})});setCatalogDraft({title:'',slug:'',description:'',category:'app',targetUrl:'',imageUrl:'',tags:'',sortOrder:0});const d=await request('/catalog');setCatalogListings(d.listings||[]);}catch(e){setError(e instanceof Error?e.message:'Could not create listing');}finally{setCatalogBusy(false);}}
 async function editCatalogListing(item:any){const title=window.prompt('Listing title',item.title);if(title===null)return;const description=window.prompt('Description',item.description);if(description===null)return;const targetUrl=window.prompt('Target URL',item.targetUrl);if(targetUrl===null)return;setCatalogBusy(true);try{await request('/catalog/'+item.id,{method:'PATCH',body:JSON.stringify({title,description,targetUrl})});const d=await request('/catalog');setCatalogListings(d.listings||[]);}catch(e){setError(e instanceof Error?e.message:'Could not edit listing');}finally{setCatalogBusy(false);}}
 async function toggleCatalogListing(item:any){setCatalogBusy(true);try{await request('/catalog/'+item.id,{method:'PATCH',body:JSON.stringify({active:!item.active})});const d=await request('/catalog');setCatalogListings(d.listings||[]);}catch(e){setError(e instanceof Error?e.message:'Could not update listing');}finally{setCatalogBusy(false);}}
 async function createAd(e:React.FormEvent){e.preventDefault();setAdsBusy(true);setError('');try{await request('/ads',{method:'POST',body:JSON.stringify(adDraft)});setAdDraft({title:'',body:'',imageUrl:'',targetUrl:'',placement:'discover',priority:0});const d=await request('/ads');setAds(d.ads||[]);}catch(e){setError(e instanceof Error?e.message:'Could not create ad campaign');}finally{setAdsBusy(false);}}
 async function toggleAd(ad:typeof ads[number]){setAdsBusy(true);try{await request('/ads/'+ad.id,{method:'PATCH',body:JSON.stringify({active:!ad.active})});const d=await request('/ads');setAds(d.ads||[]);}catch(e){setError(e instanceof Error?e.message:'Could not update ad campaign');}finally{setAdsBusy(false);}}
 async function savePlatformSettings(){setPlatformBusy(true);setError('');try{const d=await request('/platform-settings',{method:'PUT',body:JSON.stringify(platformSettings)});setPlatformSettings(d.settings||platformSettings);}catch(e){setError(e instanceof Error?e.message:'Could not save platform settings');}finally{setPlatformBusy(false);}}
 async function saveWithdrawalSettings(){setWithdrawalBusy(true);setError('');try{const d=await request('/withdrawal-settings',{method:'PUT',body:JSON.stringify(withdrawalSettings)});setWithdrawalSettings(d.settings||withdrawalSettings);}catch(e){setError(e instanceof Error?e.message:'Could not save withdrawal settings');}finally{setWithdrawalBusy(false);}}
 async function reviewWithdrawal(id:string,status:string){setWithdrawalActionBusy(id);setError('');try{await request('/withdrawals/'+id,{method:'PATCH',body:JSON.stringify({status})});const d=await request('/withdrawals?status=all');setWithdrawalRequests(d.withdrawals||[]);}catch(e){setError(e instanceof Error?e.message:'Could not update withdrawal request');}finally{setWithdrawalActionBusy('');}}
 async function reviewAgent(agent:typeof agents[number],status:string){setAgentBusy(agent.id);setError('');try{await request('/agents/'+agent.id,{method:'PATCH',body:JSON.stringify({status,commissionRate:agent.commissionRate,reviewNote:agent.reviewNote})});const d=await request('/agents');setAgents(d.agents||[]);}catch(e){setError(e instanceof Error?e.message:'Could not update Agent');}finally{setAgentBusy('');}}
 async function openSupport(id:string){setSupportBusy(true);setError('');try{const d=await request('/support/tickets/'+id+'/messages');setSupportSelected(d.ticket);setSupportStatus(d.ticket.status);setSupportAssignee(d.ticket.assignedTo||'');setSupportMessages(d.messages||[]);}catch(e){setError(e instanceof Error?e.message:'Could not open support ticket');}finally{setSupportBusy(false);}}
 async function sendSupportReply(e:React.FormEvent){e.preventDefault();if(!supportSelected||!supportReply.trim())return;setSupportBusy(true);setError('');try{await request('/support/tickets/'+supportSelected.id+'/messages',{method:'POST',body:JSON.stringify({text:supportReply})});setSupportReply('');await openSupport(supportSelected.id);const d=await request('/support/tickets?status=all');setSupportTickets(d.tickets||[]);}catch(e){setError(e instanceof Error?e.message:'Could not send support reply');}finally{setSupportBusy(false);}}
 async function assignSupportToMe(){if(!supportSelected)return;setSupportBusy(true);try{await request('/support/tickets/'+supportSelected.id,{method:'PATCH',body:JSON.stringify({assignedTo:'me'})});await openSupport(supportSelected.id);const d=await request('/support/tickets?status=all');setSupportTickets(d.tickets||[]);}catch(e){setError(e instanceof Error?e.message:'Could not assign ticket');}finally{setSupportBusy(false);}}
 async function updateSupportStatus(){if(!supportSelected)return;setSupportBusy(true);setError('');try{await request('/support/tickets/'+supportSelected.id,{method:'PATCH',body:JSON.stringify({status:supportStatus,assignedTo:supportAssignee})});await openSupport(supportSelected.id);const d=await request('/support/tickets?status=all');setSupportTickets(d.tickets||[]);}catch(e){setError(e instanceof Error?e.message:'Could not update ticket');}finally{setSupportBusy(false);}}
 async function saveRewardSettings(){setRewardBusy(true);setError('');try{const d=await request('/rewards',{method:'PUT',body:JSON.stringify(rewardSettings)});setRewardSettings(d.settings||rewardSettings);}catch(e){setError(e instanceof Error?e.message:'Could not save reward settings');}finally{setRewardBusy(false);}}
 async function saveGiftSettings(){setGiftSettingsBusy(true);setError('');try{const d=await request('/gifts/settings',{method:'PUT',body:JSON.stringify(giftSettings)});setGiftSettings(d.settings||giftSettings);}catch(e){setError(e instanceof Error?e.message:'Could not save gift settings');}finally{setGiftSettingsBusy(false);}}
 async function saveGifts(){setGiftBusy(true);setError('');try{const d=await request('/gifts',{method:'PUT',body:JSON.stringify({gifts:giftItems})});setGiftItems(d.gifts||[]);}catch(e){setError(e instanceof Error?e.message:'Could not save gift catalog');}finally{setGiftBusy(false);}}
 async function loadLiveParticipants(roomId:string){
  setLiveBusy('participants:'+roomId);
  try{const d=await request('/live/rooms/'+roomId+'/participants');setLiveSelectedRoom(roomId);setLiveParticipants(d.participants||[]);setLiveMediaAvailable(d.mediaAvailable===true);}
  catch(e){setError(e instanceof Error?e.message:'Could not load live participants');}
  finally{setLiveBusy('');}
 }
 async function removeLiveParticipant(roomId:string,participant:LiveParticipantAdmin){
  if(!window.confirm('Remove '+participant.name+' from this live room?'))return;
  setLiveBusy('remove:'+participant.id);
  try{await request('/live/rooms/'+roomId+'/participants/'+participant.id+'/remove',{method:'POST',body:'{}'});setLiveParticipants(old=>old.filter(x=>x.id!==participant.id));setLiveRooms(old=>old.map(x=>x.id===roomId?{...x,viewerCount:Math.max(0,x.viewerCount-1)}:x));}
  catch(e){setError(e instanceof Error?e.message:'Could not remove live participant');}
  finally{setLiveBusy('');}
 }
 async function recordAgentPayout(agent:{id:string;name:string;commissionBalance:number}){
  if(agent.commissionBalance<1){setError('This Agent has no payable BDT commission balance.');return;}
  const raw=window.prompt('Payout amount in whole BDT (available: ৳'+agent.commissionBalance.toLocaleString()+')',''+agent.commissionBalance);
  if(raw===null)return;const amount=Number(raw);
  if(!Number.isInteger(amount)||amount<1||amount>agent.commissionBalance){setError('Enter a whole BDT amount within the available balance.');return;}
  const reference=window.prompt('Completed payout transaction/reference ID:','');
  if(reference===null)return;
  const note=window.prompt('Optional payout note:','Manual BDT payout')??'';
  setAgentCommissionBusy('payout:'+agent.id);setError('');
  try{await request('/agents/'+agent.id+'/payouts',{method:'POST',body:JSON.stringify({amount,reference,note,idempotencyKey:crypto.randomUUID()})});await load();await loadAgentCommissionHistory(agent.id);}
  catch(e){setError(e instanceof Error?e.message:'Could not record Agent payout');}
  finally{setAgentCommissionBusy('');}
 }
 async function loadAgentCommissionHistory(id:string){
  setAgentHistoryId(id);setAgentCommissionBusy('history:'+id);setError('');
  try{const d=await request('/agents/'+id+'/commission-transactions');setAgentHistory(d.transactions||[]);}
  catch(e){setError(e instanceof Error?e.message:'Could not load Agent commission history');}
  finally{setAgentCommissionBusy('');}
 }
 async function load(){
  if(!token)return;
  setError('');
  try{
   if(can('overview:view')){
    const [d,health]=await Promise.all([request('/overview'),request('/operations/health')]);
    setStats({totalUsers:d.totalUsers||0,activeUsers:d.activeUsers||0,bannedUsers:d.bannedUsers||0});
    if(health)setOpsHealth(health);
   }
   if(can('users:view')){
    const u=await request('/users');
    setUsers(u.users||[]);
   }
   if(role==='admin'&&section==='staff'){
    const d=await request('/staff');
    setStaff(d.staff||[]);
   }
   if(can('reports:view')&&section==='reports'){const d=await request('/reports?status=open');setReports(d.reports||[]);}
   if(can('reports:view')&&section==='live'){const [rooms,reports,events]=await Promise.all([request('/live/rooms'),request('/live/reports?status=pending'),request('/live/events')]);setLiveRooms(rooms.rooms||[]);setLiveReports(reports.reports||[]);setLiveEventsAdmin(events.events||[]);}
   if(can('gifts:view')&&section==='gifts'){const [d,s]=await Promise.all([request('/gifts'),request('/gifts/settings')]);setGiftItems(d.gifts||[]);if(s.settings)setGiftSettings(s.settings);}
   if(can('rewards:view')&&section==='rewards'){const d=await request('/rewards');if(d.settings)setRewardSettings(d.settings);}
   if(can('support:view')&&section==='support'){const d=await request('/support/tickets?status=all');setSupportTickets(d.tickets||[]);if(role==='admin'){const s=await request('/staff');setSupportStaff(s.staff||[]);}}
   if(can('agents:view')&&section==='agents'){const d=await request('/agents');setAgents(d.agents||[]);}
   if(can('withdrawals:view')&&section==='withdrawals'){const [settings,requests]=await Promise.all([request('/withdrawal-settings'),request('/withdrawals?status=all')]);if(settings.settings)setWithdrawalSettings(settings.settings);setWithdrawalRequests(requests.withdrawals||[]);}
   if(can('platform:view')&&section==='platform'){const d=await request('/platform-settings');if(d.settings)setPlatformSettings(d.settings);}
   if(can('audit:view')&&section==='audit'){const d=await request('/audit-logs?limit=200');setAuditLogs(d.logs||[]);}
   if(can('analytics:view')&&section==='analytics'){const d=await request('/analytics');if(d.analytics)setAnalytics(d.analytics);}
   if(can('ads:view')&&section==='ads'){const d=await request('/ads');setAds(d.ads||[]);}
   if(can('catalog:view')&&section==='catalog'){const d=await request('/catalog');setCatalogListings(d.listings||[]);}
   if(can('payments:view')&&section==='payments'){const [settings,requests,cryptoOrders]=await Promise.all([request('/payments/settings'),request('/payments/recharges?status=all'),request('/payments/binance/orders?status=all')]);if(settings.settings)setPaymentSettings(settings.settings);setRechargeRequests(requests.requests||[]);setBinancePayOrders(cryptoOrders.orders||[]);}
   if(can('verification:view')&&section==='verification'){
    const d=await request('/verification/requests?status=pending');
    setVerificationRequests(d.requests||[]);
   }
   if(role==='admin'&&section==='guest'){
    const [settings,guestData]=await Promise.all([request('/guest-settings'),request('/guest-users')]);
    if(settings.settings)setGuestSettings({...DEFAULT_GUEST_SETTINGS,...settings.settings,
      permissions:{...DEFAULT_GUEST_SETTINGS.permissions,...settings.settings.permissions}});
    setGuestAccounts(guestData.guests||[]);
   }
  }catch(e){
   const message=e instanceof Error?e.message:'Could not load admin data';
   setError(message);
   if(/session|unauthorized|expired/i.test(message))logout();
  }
 }

 useEffect(()=>{if(token)load();},[token,role,permissions,section]);

 function logout(){
  if(token)fetch(API+'/logout',{method:'POST',headers:{Authorization:'Bearer '+token}}).catch(()=>{});
  sessionStorage.removeItem('discover_admin_token');
  sessionStorage.removeItem('discover_admin_role');
  sessionStorage.removeItem('discover_admin_permissions');
  setToken('');
  setRole('admin');
  setPermissions(['*']);
  setStats({totalUsers:0,activeUsers:0,bannedUsers:0});
  setUsers([]);
  setStaff([]);
  setSection('overview');
 }

 async function login(e:React.FormEvent){
  e.preventDefault();setBusy(true);setError('');
  try{
   const endpoint=loginMode==='admin'?'/login':'/staff/login';
   const r=await fetch(API+endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});
   const d=await r.json();
   if(!r.ok)throw new Error(d.error||'Login failed');
   const nextRole=d.role==='staff'?'staff':'admin';
   const nextPermissions:string[]=Array.isArray(d.permissions)?d.permissions:(Array.isArray(d.staff?.permissions)?d.staff.permissions:nextRole==='admin'?['*']:[]);
   sessionStorage.setItem('discover_admin_token',d.token);
   sessionStorage.setItem('discover_admin_role',nextRole);
   sessionStorage.setItem('discover_admin_permissions',JSON.stringify(nextPermissions));
   setRole(nextRole);setPermissions(nextPermissions);setToken(d.token);setPassword('');
   setSection(nextRole==='admin'?'overview':nextPermissions.includes('overview:view')?'overview':'users');
  }catch(e){setError(e instanceof Error?e.message:'Login failed');}
  finally{setBusy(false);}
 }

 function updateGuestPermission(key:GuestPermission,value:boolean){
  setGuestSettings(old=>({...old,permissions:{...old.permissions,[key]:value}}));
 }

 async function saveGuestSettings(){
  setGuestBusy(true);setError('');
  try{
   const d=await request('/guest-settings',{
    method:'PUT',body:JSON.stringify(guestSettings)
   });
   if(d.settings)setGuestSettings({...DEFAULT_GUEST_SETTINGS,...d.settings,
    permissions:{...DEFAULT_GUEST_SETTINGS.permissions,...d.settings.permissions}});
  }catch(e){
   setError(e instanceof Error?e.message:'Could not save Guest Settings');
  }finally{
   setGuestBusy(false);
  }
 }

 async function search(){
  try{const d=await request('/users?q='+encodeURIComponent(query));setUsers(d.users||[]);}
  catch(e){setError(e instanceof Error?e.message:'Search failed');}
 }
 async function ban(){
  if(!banId)return;
  try{
   await request('/users/'+banId+'/ban',{method:'POST',body:JSON.stringify({durationMinutes:banMinutes==='permanent'?null:Number(banMinutes),reason:banReason})});
   setBanId('');setBanReason('');await load();
  }catch(e){setError(e instanceof Error?e.message:'Ban failed');}
 }
 async function unban(id:string){
  try{await request('/users/'+id+'/unban',{method:'POST',body:'{}'});await load();}
  catch(e){setError(e instanceof Error?e.message:'Unban failed');}
 }
 async function removeUser(){
  if(!deleteUser||deleteConfirm!=='DELETE')return;
  setDeleteBusy(true);setError('');
  try{await request('/users/'+deleteUser.id,{method:'DELETE'});setDeleteUser(null);setDeleteConfirm('');await load();}
  catch(e){setError(e instanceof Error?e.message:'User deletion failed');}
  finally{setDeleteBusy(false);}
 }
 async function adjustGuestCoins(e:React.FormEvent){
  e.preventDefault();if(!guestWalletId||!guestCoinKey)return;
  setGuestCoinBusy(true);setError('');
  try{
   await request('/guest-wallets/'+guestWalletId+'/coins',{method:'POST',body:JSON.stringify({amount:Number(guestCoinAmount),reason:guestCoinReason,idempotencyKey:guestCoinKey})});
   setGuestCoinAmount('');setGuestCoinReason('');setGuestCoinKey(crypto.randomUUID());await load();
  }catch(e){setError(e instanceof Error?e.message:'Guest coin adjustment failed');}
  finally{setGuestCoinBusy(false);}
 }

 async function reviewReport(id:string,status:'reviewing'|'resolved'|'dismissed',action:'none'|'ban_24h'|'ban_7d'|'ban_permanent'|'unban'='none'){
  const note=window.prompt('Moderation note (optional):','')??'';setReportBusy(id);setError('');
  try{await request('/reports/'+id,{method:'PATCH',body:JSON.stringify({status,action,note})});setReports(old=>old.filter(x=>x.id!==id));}
  catch(e){setError(e instanceof Error?e.message:'Could not update report');}finally{setReportBusy('');}
 }
 async function reviewVerification(id:string,decision:'verified'|'rejected'){
  const note=(verificationNotes[id]||'').trim();
  if(decision==='rejected'&&!note){setError('Add a review note when rejecting a verification request.');return;}
  setVerificationBusy(id);setError('');
  try{
   await request('/verification/'+id+'/review',{method:'PATCH',body:JSON.stringify({decision,note})});
   setVerificationRequests(old=>old.filter(item=>item.id!==id));
  }catch(e){setError(e instanceof Error?e.message:'Could not review verification request');}
  finally{setVerificationBusy('');}
 }
 async function viewVerificationPhoto(id:string,kind:'ordinary'|'live'){
  try{
   const r=await fetch(API+'/verification/'+id+'/photo/'+kind,{headers:{Authorization:'Bearer '+token}});
   if(!r.ok){const d=await r.json().catch(()=>({}));throw new Error(d.error||'Could not open verification photo');}
   const url=URL.createObjectURL(await r.blob());
   const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener';link.click();
   window.setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(e){setError(e instanceof Error?e.message:'Could not open verification photo');}
 }
 async function createVirtualAccount(e:React.FormEvent){e.preventDefault();setVirtualBusy(true);setError('');try{const d=await request('/virtual-accounts',{method:'POST',body:JSON.stringify({displayName:virtualName,accountKind:virtualKind,bio:virtualBio})});setVirtualModal(false);setVirtualName('');setVirtualBio('');await load();setError('Created '+d.user.displayName+' ('+d.user.accountKind+'). AI runtime is not connected yet.');}catch(e){setError(e instanceof Error?e.message:'Could not create virtual account');}finally{setVirtualBusy(false);}}
 async function updateAccountKind(userId:string,accountKind:string){setError('');try{await request('/users/'+userId+'/account-kind',{method:'PATCH',body:JSON.stringify({accountKind})});setUsers(old=>old.map(u=>u.id===userId?{...u,accountKind:accountKind as AdminUser['accountKind']}:u));}catch(e){setError(e instanceof Error?e.message:'Could not update account designation');}}
 async function adjustDiamonds(e:React.FormEvent){e.preventDefault();if(!diamondId||!diamondKey)return;setDiamondBusy(true);setError('');try{await request('/users/'+diamondId+'/diamonds',{method:'PATCH',body:JSON.stringify({amount:Number(diamondAmount),reason:diamondReason,idempotencyKey:diamondKey})});setDiamondId('');setDiamondAmount('');setDiamondReason('');setDiamondKey('');await load();}catch(e){setError(e instanceof Error?e.message:'Diamond adjustment failed');}finally{setDiamondBusy(false);}}
 async function adjustCoins(e:React.FormEvent){
  e.preventDefault();if(!coinId||!coinKey)return;
  setCoinBusy(true);setError('');
  try{
   await request('/users/'+coinId+'/coins',{method:'POST',body:JSON.stringify({amount:Number(coinAmount),reason:coinReason,idempotencyKey:coinKey})});
   setCoinId('');setCoinAmount('');setCoinReason('');setCoinKey('');await load();
  }catch(e){setError(e instanceof Error?e.message:'Coin adjustment failed');}
  finally{setCoinBusy(false);}
 }

 function openCreateStaff(){
  setEditingStaff(null);setStaffName('');setStaffEmail('');setStaffPassword('');
  setStaffPermissions([]);setStaffActive(true);setStaffModal(true);
 }
 function openEditStaff(s:Staff){
  setEditingStaff(s);setStaffName(s.name);setStaffEmail(s.email);setStaffPassword('');
  setStaffPermissions(s.permissions||[]);setStaffActive(s.isActive);setStaffModal(true);
 }
 function togglePermission(p:string){
  setStaffPermissions(old=>old.includes(p)?old.filter(x=>x!==p):[...old,p]);
 }
 async function saveStaff(e:React.FormEvent){
  e.preventDefault();setStaffBusy(true);setError('');
  try{
   const body:Record<string,unknown>={name:staffName,email:staffEmail,permissions:staffPermissions,isActive:staffActive};
   if(staffPassword)body.password=staffPassword;
   if(!editingStaff&&!staffPassword)throw new Error('Password is required for a new Staff account.');
   await request(editingStaff?'/staff/'+editingStaff.id:'/staff',{
    method:editingStaff?'PATCH':'POST',body:JSON.stringify(body)
   });
   setStaffModal(false);await load();
  }catch(e){setError(e instanceof Error?e.message:'Staff save failed');}
  finally{setStaffBusy(false);}
 }

 if(!token)return <main className="admin-login"><form onSubmit={login}>
  <div className="admin-logo">D</div><small>DISCOVER CONTROL CENTER</small>
  <h1>{loginMode==='admin'?'Super Admin sign in':'Staff sign in'}</h1>
  <p>{loginMode==='admin'?'Sign in with your private Super Admin credentials.':'Sign in using your Staff account credentials.'}</p>
  <div className="admin-login-modes">
   <button type="button" className={loginMode==='admin'?'active':''} onClick={()=>{setLoginMode('admin');setError('');}}>Super Admin</button>
   <button type="button" className={loginMode==='staff'?'active':''} onClick={()=>{setLoginMode('staff');setError('');}}>Staff</button>
  </div>
  <label>Email</label><input type="email" required autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/>
  <label>Password</label><input type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/>
  {error&&<p className="admin-error">{error}</p>}
  <button disabled={busy}>{busy?'Signing in…':'Sign in securely'}</button>
  <a href="/">Return to Discover</a>
 </form></main>;

 const visibleSections=[
  ...(can('overview:view')?[{id:'overview' as const,label:'▦ Overview'}]:[]),
  ...(can('users:view')?[{id:'users' as const,label:'♙ Users'}]:[]),
  ...(role==='admin'?[{id:'staff' as const,label:'♧ Staff Management'},{id:'guest' as const,label:'♙ Guest Settings'}]:[]),
  ...(can('verification:view')?[{id:'verification' as const,label:'✓ Verification'}]:[]),
  ...(can('reports:view')?[{id:'reports' as const,label:'⚑ User Reports'}]:[]),
  ...(can('reports:view')?[{id:'live' as const,label:'◉ Live Moderation'}]:[]),
  ...(can('gifts:view')?[{id:'gifts' as const,label:'🎁 Gift Management'}]:[]),
  ...(can('rewards:view')?[{id:'rewards' as const,label:'🪙 Reward Management'}]:[]),
  ...(can('support:view')?[{id:'support' as const,label:'☏ Customer Support'}]:[]),
  ...(can('agents:view')?[{id:'agents' as const,label:'♙ Agent Management'}]:[]),
  ...(can('withdrawals:view')?[{id:'withdrawals' as const,label:'⇩ Withdrawals'}]:[]),
  ...(can('platform:view')?[{id:'platform' as const,label:'⚙ Platform Settings'}]:[]),
  ...(can('audit:view')?[{id:'audit' as const,label:'▤ Audit Logs'}]:[]),
  ...(can('analytics:view')?[{id:'analytics' as const,label:'▥ Analytics'}]:[]),
  ...(can('ads:view')?[{id:'ads' as const,label:'▣ Ads Management'}]:[]),
  ...(can('catalog:view')?[{id:'catalog' as const,label:'▤ Discover Catalog'}]:[]),
  ...(can('payments:view')?[{id:'payments' as const,label:'৳ Payment Management'}]:[])
 ];

 return <div className="admin-shell">
  <aside className="admin-side">
   <div className="admin-brand"><span>D</span><b>Discover Admin</b></div>
   <small>CONTROL CENTER</small>
   {visibleSections.map(item=><button key={item.id} className={section===item.id?'selected':''} onClick={()=>setSection(item.id)}>{item.label}</button>)}
   <div className="admin-side-bottom">
    <span>{role==='admin'?'Super Admin':'Staff Account'}</span>
    <button onClick={logout}>Sign out</button><a href="/">Open Discover ↗</a>
   </div>
  </aside>
  <main className="admin-main">
   <header><div><small>DISCOVER / ADMIN</small><h1>{section==='overview'?'Overview':section==='users'?'User management':section==='staff'?'Staff management':section==='guest'?'Guest Settings':section==='reports'?'User reports':section==='live'?'Live moderation':section==='gifts'?'Gift management':section==='rewards'?'Reward management':section==='support'?'Customer support':section==='agents'?'Agent management':section==='withdrawals'?'Withdrawal management':section==='platform'?'Platform settings':section==='audit'?'Audit logs':section==='analytics'?'Analytics':section==='ads'?'Ads management':section==='catalog'?'Discover catalog':section==='payments'?'Payment management':'Profile verification'}</h1></div><button className="admin-refresh" onClick={load}>Refresh ↻</button></header>
   {error&&<p className="admin-error">{error}</p>}

   {role==='staff'&&visibleSections.length===0&&<section className="admin-panel">
    <h2>No permissions assigned</h2>
    <p>Your Staff account is active, but the Super Admin has not granted any Admin Panel permissions. Please contact the Super Admin.</p>
   </section>}

   {section==='overview'&&can('overview:view')&&<>
    <div className="admin-cards">
     <article><small>TOTAL USERS</small><strong>{stats.totalUsers.toLocaleString()}</strong><span>Registered accounts</span></article>
     <article><small>ACTIVE USERS</small><strong>{stats.activeUsers.toLocaleString()}</strong><span>Currently allowed</span></article>
     <article><small>BANNED USERS</small><strong>{stats.bannedUsers.toLocaleString()}</strong><span>Restricted accounts</span></article>
    </div>
    <section className="admin-panel admin-operations-health"><div className="admin-staff-heading"><div><h2>System health</h2><p>Runtime and integration readiness. Secrets and credential values are never displayed.</p></div><span className={opsHealth.status==='healthy'?'status-on':'status-off'}>{opsHealth.status}</span></div><div className="admin-cards"><article><small>DATABASE</small><strong>{opsHealth.database}</strong><span>MongoDB connection</span></article><article><small>UPTIME</small><strong>{Math.floor(opsHealth.uptimeSeconds/3600)}h {Math.floor((opsHealth.uptimeSeconds%3600)/60)}m</strong><span>{opsHealth.nodeVersion}</span></article><article><small>MEMORY</small><strong>{opsHealth.memoryMb.rss} MB</strong><span>RSS · heap {opsHealth.memoryMb.heapUsed}/{opsHealth.memoryMb.heapTotal} MB</span></article></div><div className="admin-modules"><span>LiveKit: {opsHealth.integrations.liveKitConfigured?'Configured':'Not configured'}</span><span>Binance Pay credentials: {opsHealth.integrations.binancePayConfigured?'Configured':'Not configured'}</span><span>Binance Pay: {opsHealth.integrations.binancePayEnabled?'Enabled':'Disabled'}</span><span>Payout encryption: {opsHealth.integrations.payoutEncryptionConfigured?'Configured':'Not configured'}</span></div></section>
    <section className="admin-panel"><h2>Management modules</h2><p>Platform modules, moderation, rewards, withdrawals, Agent management and customer support are now configurable here.</p>
     <div className="admin-modules"><span>Advertisement control</span><span>Coin & Diamond wallets</span><span>Gift catalog & rewards</span><span>Agent & referral management</span><span>AI / Official accounts</span><span>User reports & moderation</span><span>Customer support</span><span>Withdrawal review</span><span>Platform controls</span><span>Analytics & audit logs</span><span>Manual BDT payment review</span><span>Live moderation (streaming pending)</span></div>
    </section>
   </>}

   {section==='users'&&can('users:view')&&<section className="admin-panel">
    <div className="admin-user-tools"><input placeholder="Search name, email or phone" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>e.key==='Enter'&&search()}/><button onClick={search}>Search</button>{can('users:manage')&&<button className="admin-primary" onClick={()=>setVirtualModal(true)}>+ Create AI / Official account</button>}</div>
    <div className="admin-table-wrap"><table><thead><tr><th>User</th><th>Contact</th><th>Coins</th><th>Diamonds</th><th>Account type</th><th>Status</th><th>Action</th></tr></thead><tbody>
     {users.map(u=><tr key={u.id}>
      <td><b>{u.displayName||'Unnamed user'}</b><small>{u.id}</small></td>
      <td>{u.email||u.phone||'—'}</td><td><b>{u.coinBalance.toLocaleString()}</b></td><td><b>{u.diamondBalance.toLocaleString()}</b></td><td><select value={u.accountKind||'human'} disabled={!can('users:manage')} onChange={e=>updateAccountKind(u.id,e.target.value)}><option value="human">Human</option><option value="ai">AI account</option><option value="virtual">Virtual account</option><option value="official">Official account</option></select></td>
      <td><i className={u.isActive?'status-on':'status-off'}/>{u.isActive?'Active':'Banned'}</td>
      <td>
       {can('coins:adjust')&&<button className="admin-unban" onClick={()=>{setCoinId(u.id);setCoinAmount('');setCoinReason('');setCoinKey(crypto.randomUUID());}}>Adjust coins</button>}{' '}{can('diamonds:adjust')&&<button className="admin-unban" onClick={()=>{setDiamondId(u.id);setDiamondAmount('');setDiamondReason('');setDiamondKey(crypto.randomUUID());}}>Adjust Diamonds</button>}
       {' '}
       {u.isActive&&can('users:ban')&&<button className="admin-danger" onClick={()=>setBanId(u.id)}>Ban</button>}
       {!u.isActive&&can('users:unban')&&<button className="admin-unban" onClick={()=>unban(u.id)}>Unban</button>}
       {' '}
       {can('users:delete')&&<button className="admin-danger" onClick={()=>{setDeleteUser(u);setDeleteConfirm('');}}>Delete</button>}
      </td>
     </tr>)}
    </tbody></table>{!users.length&&<p className="admin-muted">No users found.</p>}</div>
   </section>}

   {section==='verification'&&can('verification:view')&&<section className="admin-panel">
    <div className="admin-staff-heading"><div><h2>Pending profile verification</h2><p>Review both submitted photos before approving the Verified badge. Verification photos are served only through this authenticated Admin endpoint.</p></div><button className="admin-refresh" onClick={load}>Refresh ↻</button></div>
    <div className="admin-table-wrap"><table><thead><tr><th>User</th><th>Submitted</th><th>Photos</th><th>Review note</th><th>Decision</th></tr></thead><tbody>
     {verificationRequests.map(item=><tr key={item.id}>
      <td><b>{item.displayName}</b><small>{item.email||item.phone||item.id}</small></td>
      <td>{item.submittedAt?new Date(item.submittedAt).toLocaleString():'—'}</td>
      <td><button className="admin-unban" onClick={()=>viewVerificationPhoto(item.id,'ordinary')}>Ordinary photo</button>{' '}<button className="admin-unban" onClick={()=>viewVerificationPhoto(item.id,'live')}>Live photo</button></td>
      <td><input maxLength={500} value={verificationNotes[item.id]||''} onChange={e=>setVerificationNotes(old=>({...old,[item.id]:e.target.value}))} placeholder="Required if rejected"/></td>
      <td>{can('verification:review')?<><button className="admin-primary" disabled={verificationBusy===item.id} onClick={()=>reviewVerification(item.id,'verified')}>Approve</button>{' '}<button className="admin-danger" disabled={verificationBusy===item.id||!(verificationNotes[item.id]||'').trim()} onClick={()=>reviewVerification(item.id,'rejected')}>Reject</button></>:<span className="admin-muted">View only</span>}</td>
     </tr>)}
    </tbody></table>{!verificationRequests.length&&<p className="admin-muted">No pending verification requests.</p>}</div>
   </section>}
   {section==='payments'&&can('payments:view')&&<section className="admin-panel"><h2>Manual BDT recharge settings</h2><p>This is a manual review flow, not a connected bKash/Nagad payment gateway. Do not enable until payment instructions and the BDT-to-Coin rate are configured.</p><div className="admin-form-grid"><label><input type="checkbox" checked={paymentSettings.manualBdtEnabled} disabled={!can('payments:manage')} onChange={e=>setPaymentSettings(v=>({...v,manualBdtEnabled:e.target.checked}))}/> Enable manual BDT recharge</label><label>Coins per BDT<input type="number" min="0.01" max="1000" step="0.01" value={paymentSettings.coinsPerBdt} disabled={!can('payments:manage')} onChange={e=>setPaymentSettings(v=>({...v,coinsPerBdt:Number(e.target.value)}))}/></label><label>Minimum BDT<input type="number" min="1" value={paymentSettings.minimumBdt} disabled={!can('payments:manage')} onChange={e=>setPaymentSettings(v=>({...v,minimumBdt:Number(e.target.value)}))}/></label><label>Maximum BDT<input type="number" min="1" value={paymentSettings.maximumBdt} disabled={!can('payments:manage')} onChange={e=>setPaymentSettings(v=>({...v,maximumBdt:Number(e.target.value)}))}/></label><label><input type="checkbox" checked={paymentSettings.methods.includes('bkash')} disabled={!can('payments:manage')} onChange={e=>setPaymentSettings(v=>({...v,methods:e.target.checked?[...v.methods.filter(m=>m!=='bkash'),'bkash']:v.methods.filter(m=>m!=='bkash')}))}/> bKash</label><label><input type="checkbox" checked={paymentSettings.methods.includes('nagad')} disabled={!can('payments:manage')} onChange={e=>setPaymentSettings(v=>({...v,methods:e.target.checked?[...v.methods.filter(m=>m!=='nagad'),'nagad']:v.methods.filter(m=>m!=='nagad')}))}/> Nagad</label><label><input type="checkbox" checked={paymentSettings.methods.includes('bank')} disabled={!can('payments:manage')} onChange={e=>setPaymentSettings(v=>({...v,methods:e.target.checked?[...v.methods.filter(m=>m!=='bank'),'bank']:v.methods.filter(m=>m!=='bank')}))}/> Bank transfer</label><label>Payment instructions<textarea maxLength={2000} value={paymentSettings.instructions} disabled={!can('payments:manage')} onChange={e=>setPaymentSettings(v=>({...v,instructions:e.target.value}))}/></label></div><div className="admin-staff-heading"><div><h2>Binance Pay crypto recharge</h2><p>Requires a Binance Pay merchant account and server-side API credentials. Credits are issued only after a verified Binance webhook or server-side order status check.</p></div></div><div className="admin-form-grid"><label><input type="checkbox" checked={paymentSettings.binancePayEnabled} disabled={!can('payments:manage')} onChange={e=>setPaymentSettings(v=>({...v,binancePayEnabled:e.target.checked}))}/> Enable Binance Pay</label><label>Coins per USDT<input type="number" min="0.01" max="1000000" step="0.01" value={paymentSettings.binancePayCoinsPerUsdt} disabled={!can('payments:manage')} onChange={e=>setPaymentSettings(v=>({...v,binancePayCoinsPerUsdt:Number(e.target.value)}))}/></label><label>Minimum USDT<input type="number" min="0.01" max="100000" step="0.01" value={paymentSettings.binancePayMinimumUsdt} disabled={!can('payments:manage')} onChange={e=>setPaymentSettings(v=>({...v,binancePayMinimumUsdt:Number(e.target.value)}))}/></label><label>Maximum USDT<input type="number" min="0.01" max="100000" step="0.01" value={paymentSettings.binancePayMaximumUsdt} disabled={!can('payments:manage')} onChange={e=>setPaymentSettings(v=>({...v,binancePayMaximumUsdt:Number(e.target.value)}))}/></label>{['USDT','USDC','BNB','BTC'].map(currency=><label key={currency}><input type="checkbox" checked={paymentSettings.binancePaySupportedCurrencies.includes(currency)} disabled={!can('payments:manage')} onChange={e=>setPaymentSettings(v=>({...v,binancePaySupportedCurrencies:e.target.checked?[...v.binancePaySupportedCurrencies,currency]:v.binancePaySupportedCurrencies.filter(x=>x!==currency)}))}/> Accept {currency}</label>)}</div>{can('payments:manage')&&<button className="admin-primary" disabled={paymentBusy} onClick={savePaymentSettings}>{paymentBusy?'Saving…':'Save payment settings'}</button>}<div className="admin-staff-heading"><div><h2>Recharge requests</h2><p>Approved requests credit Coins through the idempotent wallet ledger.</p></div><button className="admin-refresh" onClick={load}>Refresh ↻</button></div><div className="admin-table-wrap"><table><thead><tr><th>User</th><th>Amount</th><th>Method / sender</th><th>Transaction reference</th><th>Status</th><th>Action</th></tr></thead><tbody>{rechargeRequests.map(r=><tr key={r.id}><td><b>{r.userName}</b><small>{r.contact||r.userId}</small></td><td>৳{r.amountBdt.toLocaleString()}<small>{r.coinsCredited.toLocaleString()} coins credited</small></td><td>{r.method}<small>{r.senderAccount}</small></td><td>{r.transactionReference}</td><td>{r.status}</td><td>{can('payments:review')&&r.status==='pending'?<><button className="admin-primary" disabled={paymentActionBusy===r.id} onClick={()=>reviewRecharge(r.id,'approved')}>Approve + credit</button>{' '}<button className="admin-danger" disabled={paymentActionBusy===r.id} onClick={()=>reviewRecharge(r.id,'rejected')}>Reject</button></>:<span className="admin-muted">—</span>}</td></tr>)}</tbody></table>{!rechargeRequests.length&&<p className="admin-muted">No recharge requests.</p>}</div><div className="admin-staff-heading"><div><h2>Binance Pay crypto orders</h2><p>Successful payments are credited automatically only after signature-verified webhook or server-side status confirmation.</p></div><button className="admin-refresh" onClick={load}>Refresh ↻</button></div><div className="admin-table-wrap"><table><thead><tr><th>User</th><th>USDT</th><th>Coin credit</th><th>Merchant order</th><th>Payment transaction</th><th>Status</th><th>Created / paid</th></tr></thead><tbody>{binancePayOrders.map(order=><tr key={order.id}><td><b>{order.userName}</b><small>{order.contact||order.userId}</small></td><td>{order.amountUsdt}</td><td>{order.coinsToCredit.toLocaleString()}</td><td>{order.merchantTradeNo}</td><td>{order.transactionId||'—'}</td><td>{order.status}</td><td>{order.createdAt?new Date(order.createdAt).toLocaleString():'—'}<small>{order.paidAt?'Paid '+new Date(order.paidAt).toLocaleString():''}</small></td></tr>)}</tbody></table>{!binancePayOrders.length&&<p className="admin-muted">No Binance Pay orders.</p>}</div></section>}
   {section==='ads'&&can('ads:view')&&<section className="admin-panel"><h2>Advertisement campaigns</h2><p>Campaigns can be scheduled and displayed in Discover, sidebar or Wallet placements. Campaign billing and ad-network integrations are not enabled.</p>{can('ads:manage')&&<form onSubmit={createAd} className="admin-form-grid"><label>Campaign title<input required minLength={3} maxLength={100} value={adDraft.title} onChange={e=>setAdDraft(v=>({...v,title:e.target.value}))}/></label><label>Placement<select value={adDraft.placement} onChange={e=>setAdDraft(v=>({...v,placement:e.target.value}))}><option value="discover">Discover</option><option value="sidebar">Sidebar</option><option value="wallet">Wallet</option></select></label><label>Body / description<textarea maxLength={500} value={adDraft.body} onChange={e=>setAdDraft(v=>({...v,body:e.target.value}))}/></label><label>Image URL (optional)<input type="url" value={adDraft.imageUrl} onChange={e=>setAdDraft(v=>({...v,imageUrl:e.target.value}))}/></label><label>Target URL<input required type="url" value={adDraft.targetUrl} onChange={e=>setAdDraft(v=>({...v,targetUrl:e.target.value}))}/></label><label>Priority (0–1000)<input type="number" min="0" max="1000" value={adDraft.priority} onChange={e=>setAdDraft(v=>({...v,priority:Number(e.target.value)}))}/></label><button className="admin-primary" disabled={adsBusy||!adDraft.title.trim()||!adDraft.targetUrl.trim()}>{adsBusy?'Saving…':'Create campaign'}</button></form>}<div className="admin-table-wrap"><table><thead><tr><th>Campaign</th><th>Placement</th><th>Priority</th><th>Impressions</th><th>Clicks</th><th>Status</th><th>Action</th></tr></thead><tbody>{ads.map(ad=><tr key={ad.id}><td><b>{ad.title}</b><small>{ad.targetUrl}</small></td><td>{ad.placement}</td><td>{ad.priority}</td><td>{ad.impressions.toLocaleString()}</td><td>{ad.clicks.toLocaleString()}</td><td>{ad.active?'Active':'Paused'}</td><td>{can('ads:manage')&&<button className="admin-unban" disabled={adsBusy} onClick={()=>toggleAd(ad)}>{ad.active?'Pause':'Activate'}</button>}</td></tr>)}</tbody></table>{!ads.length&&<p className="admin-muted">No ad campaigns created.</p>}</div></section>}
   {section==='catalog'&&can('catalog:view')&&<section className="admin-panel"><h2>Discover listings</h2><p>Only Admin and authorized Staff can publish catalog entries. User submissions are disabled in this phase.</p>{can('catalog:manage')&&<form className="admin-form-grid" onSubmit={createCatalogListing}><label>Title<input required minLength={3} maxLength={100} value={catalogDraft.title} onChange={e=>setCatalogDraft(v=>({...v,title:e.target.value}))}/></label><label>Slug<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" placeholder="example-listing" value={catalogDraft.slug} onChange={e=>setCatalogDraft(v=>({...v,slug:e.target.value.toLowerCase()}))}/></label><label>Category<select value={catalogDraft.category} onChange={e=>setCatalogDraft(v=>({...v,category:e.target.value}))}><option value="app">App</option><option value="website">Website</option><option value="tool">Tool</option></select></label><label>Target URL<input type="url" required value={catalogDraft.targetUrl} onChange={e=>setCatalogDraft(v=>({...v,targetUrl:e.target.value}))}/></label><label>Image URL (optional)<input type="url" value={catalogDraft.imageUrl} onChange={e=>setCatalogDraft(v=>({...v,imageUrl:e.target.value}))}/></label><label>Sort order<input type="number" min="0" max="10000" value={catalogDraft.sortOrder} onChange={e=>setCatalogDraft(v=>({...v,sortOrder:Number(e.target.value)}))}/></label><label>Description<textarea required minLength={10} maxLength={2000} value={catalogDraft.description} onChange={e=>setCatalogDraft(v=>({...v,description:e.target.value}))}/></label><label>Tags (comma separated)<input value={catalogDraft.tags} onChange={e=>setCatalogDraft(v=>({...v,tags:e.target.value}))}/></label><button className="admin-primary" disabled={catalogBusy||!catalogDraft.title.trim()||!catalogDraft.slug.trim()||!catalogDraft.targetUrl.trim()}>{catalogBusy?'Saving…':'Publish listing'}</button></form>}<div className="admin-table-wrap"><table><thead><tr><th>Listing</th><th>Category</th><th>Slug</th><th>Status</th><th>Action</th></tr></thead><tbody>{catalogListings.map(item=><tr key={item.id}><td><b>{item.title}</b><small>{item.targetUrl}</small></td><td>{item.category}</td><td>{item.slug}</td><td>{item.active?'Published':'Hidden'}</td><td>{can('catalog:manage')&&<><button className="admin-unban" disabled={catalogBusy} onClick={()=>editCatalogListing(item)}>Edit</button>{' '}<button className="admin-unban" disabled={catalogBusy} onClick={()=>toggleCatalogListing(item)}>{item.active?'Hide':'Publish'}</button></>}</td></tr>)}</tbody></table>{!catalogListings.length&&<p className="admin-muted">No catalog listings created.</p>}</div></section>}
   {section==='analytics'&&can('analytics:view')&&<section className="admin-panel"><div className="admin-staff-heading"><div><h2>Platform analytics</h2><p>Operational activity and coin ledger totals. These are not fiat revenue figures; payment-provider reporting is not connected.</p></div><button className="admin-refresh" onClick={load}>Refresh ↻</button></div><div className="admin-cards"><article><small>TOTAL USERS</small><strong>{analytics.totalUsers.toLocaleString()}</strong><span>{analytics.newUsers7d.toLocaleString()} joined in 7 days</span></article><article><small>ACTIVE USERS</small><strong>{analytics.activeUsers.toLocaleString()}</strong><span>{analytics.bannedUsers.toLocaleString()} banned</span></article><article><small>TOTAL COIN BALANCE</small><strong>{analytics.totalCoinBalance.toLocaleString()}</strong><span>Across normal accounts</span></article><article><small>COINS CREDITED</small><strong>{analytics.coinsCredited.toLocaleString()}</strong><span>Completed ledger entries</span></article><article><small>COINS DEBITED</small><strong>{analytics.coinsDebited.toLocaleString()}</strong><span>Completed ledger entries</span></article><article><small>COIN TRANSACTIONS</small><strong>{analytics.coinTransactions.toLocaleString()}</strong><span>Completed entries</span></article><article><small>GIFTS SENT</small><strong>{analytics.giftsSent.toLocaleString()}</strong><span>Gift events</span></article><article><small>PENDING WITHDRAWALS</small><strong>{analytics.pendingWithdrawals.toLocaleString()}</strong><span>{analytics.paidWithdrawals.toLocaleString()} paid</span></article><article><small>SUPPORT TICKETS</small><strong>{analytics.pendingSupportTickets.toLocaleString()}</strong><span>Open / in progress / waiting</span></article><article><small>AGENTS</small><strong>{analytics.approvedAgents.toLocaleString()}</strong><span>{analytics.pendingAgents.toLocaleString()} pending applications</span></article></div></section>}
   {section==='audit'&&can('audit:view')&&<section className="admin-panel"><div className="admin-staff-heading"><div><h2>Security audit log</h2><p>Admin and Staff write actions are recorded with actor, target, timestamp and response status. Sensitive payout details and passwords are not stored here.</p></div><button className="admin-refresh" onClick={load}>Refresh ↻</button></div><div className="admin-table-wrap"><table><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Target</th><th>Result</th><th>Details</th></tr></thead><tbody>{auditLogs.map(log=><tr key={log.id}><td>{log.createdAt?new Date(log.createdAt).toLocaleString():'—'}</td><td>{log.actorType}<small>{log.actorId}</small></td><td>{log.action}</td><td>{log.targetId||'—'}</td><td>{log.statusCode}</td><td>{Object.entries(log.details||{}).map(([k,v])=>k+': '+String(v)).join(' · ')||'—'}</td></tr>)}</tbody></table>{!auditLogs.length&&<p className="admin-muted">No audit entries yet.</p>}</div></section>}
   {section==='platform'&&can('platform:view')&&<section className="admin-panel"><h2>App & website module controls</h2><p>These controls apply to authenticated app and website API requests. Admin Panel remains available while maintenance mode is enabled.</p><div className="admin-form-grid">{(['discoverEnabled','randomsEnabled','chatEnabled','walletEnabled','liveEnabled','supportEnabled'] as const).map(key=><label key={key}><input type="checkbox" checked={platformSettings[key]} disabled={!can('platform:manage')} onChange={e=>setPlatformSettings(v=>({...v,[key]:e.target.checked}))}/> {key.replace('Enabled','').replace(/([A-Z])/g,' $1').trim()} enabled</label>)}<label><input type="checkbox" checked={platformSettings.maintenanceMode} disabled={!can('platform:manage')} onChange={e=>setPlatformSettings(v=>({...v,maintenanceMode:e.target.checked}))}/> Maintenance mode</label><label>Maintenance message<textarea maxLength={300} disabled={!can('platform:manage')} value={platformSettings.maintenanceMessage} onChange={e=>setPlatformSettings(v=>({...v,maintenanceMessage:e.target.value}))}/></label></div>{can('platform:manage')&&<button className="admin-primary" disabled={platformBusy} onClick={savePlatformSettings}>{platformBusy?'Saving…':'Save platform settings'}</button>}</section>}
   {section==='withdrawals'&&can('withdrawals:view')&&<section className="admin-panel"><h2>Withdrawal eligibility & limits</h2><p>Withdrawals are disabled by default. Approval is manual; marking a request paid records the Admin decision but does not send funds automatically.</p><div className="admin-form-grid"><label><input type="checkbox" checked={withdrawalSettings.withdrawalsEnabled} disabled={!can('withdrawals:manage')} onChange={e=>setWithdrawalSettings(v=>({...v,withdrawalsEnabled:e.target.checked}))}/> Enable coin withdrawals</label><label>Minimum coins<input type="number" min="1" max="100000000" value={withdrawalSettings.minimumCoins} disabled={!can('withdrawals:manage')} onChange={e=>setWithdrawalSettings(v=>({...v,minimumCoins:Number(e.target.value)}))}/></label><label>Maximum coins<input type="number" min="1" max="100000000" value={withdrawalSettings.maximumCoins} disabled={!can('withdrawals:manage')} onChange={e=>setWithdrawalSettings(v=>({...v,maximumCoins:Number(e.target.value)}))}/></label><label>Fee percent<input type="number" min="0" max="30" step="0.1" value={withdrawalSettings.feePercent} disabled={!can('withdrawals:manage')} onChange={e=>setWithdrawalSettings(v=>({...v,feePercent:Number(e.target.value)}))}/></label><label>Minimum account age (days)<input type="number" min="0" max="3650" value={withdrawalSettings.minimumAccountAgeDays} disabled={!can('withdrawals:manage')} onChange={e=>setWithdrawalSettings(v=>({...v,minimumAccountAgeDays:Number(e.target.value)}))}/></label><label>Minimum referral count<input type="number" min="0" max="1000000" value={withdrawalSettings.minimumReferralCount} disabled={!can('withdrawals:manage')} onChange={e=>setWithdrawalSettings(v=>({...v,minimumReferralCount:Number(e.target.value)}))}/></label><label><input type="checkbox" checked={withdrawalSettings.requireVerifiedProfile} disabled={!can('withdrawals:manage')} onChange={e=>setWithdrawalSettings(v=>({...v,requireVerifiedProfile:e.target.checked}))}/> Require Admin-approved profile verification</label></div>{can('withdrawals:manage')&&<button className="admin-primary" disabled={withdrawalBusy} onClick={saveWithdrawalSettings}>{withdrawalBusy?'Saving…':'Save withdrawal settings'}</button>}<div className="admin-staff-heading"><div><h2>Withdrawal requests</h2><p>Coin amounts are reserved from the user's wallet when a request is submitted. Rejection automatically refunds the reserved coins.</p></div><button className="admin-refresh" onClick={load}>Refresh ↻</button></div><div className="admin-table-wrap"><table><thead><tr><th>User</th><th>Requested</th><th>Fee / Net</th><th>Payout details</th><th>Status</th><th>Decision</th></tr></thead><tbody>{withdrawalRequests.map(w=><tr key={w.id}><td><b>{w.userName}</b><small>{w.contact||w.userId}</small></td><td>{w.amount.toLocaleString()} coins</td><td>{w.feeCoins.toLocaleString()} fee<small>{w.netCoins.toLocaleString()} net</small></td><td><b>{w.payoutMethod}</b><small>{w.payoutAccount}</small></td><td>{w.status}</td><td>{can('withdrawals:review')&&w.status==='pending'?<><button className="admin-primary" disabled={withdrawalActionBusy===w.id} onClick={()=>reviewWithdrawal(w.id,'approved')}>Approve</button>{' '}<button className="admin-danger" disabled={withdrawalActionBusy===w.id} onClick={()=>reviewWithdrawal(w.id,'rejected')}>Reject + refund</button></>:can('withdrawals:review')&&w.status==='approved'?<button className="admin-primary" disabled={withdrawalActionBusy===w.id} onClick={()=>reviewWithdrawal(w.id,'paid')}>Mark paid</button>:<span className="admin-muted">—</span>}</td></tr>)}</tbody></table>{!withdrawalRequests.length&&<p className="admin-muted">No withdrawal requests.</p>}</div></section>}
   {section==='agents'&&can('agents:view')&&<section className="admin-panel"><div className="admin-staff-heading"><div><h2>Agent applications & accounts</h2><p>Approve Agents, manage referral codes and configure commission rates. Approved Agents earn the configured percentage of eligible referred-user BDT recharges.</p></div><button className="admin-refresh" onClick={load}>Refresh ↻</button></div><div className="admin-table-wrap"><table><thead><tr><th>Applicant</th><th>Application</th><th>Status / Code</th><th>Referrals</th><th>Commission %</th><th>Admin note</th><th>Commission adjustment</th><th>Action</th></tr></thead><tbody>{agents.map(agent=><tr key={agent.id}><td><b>{agent.name}</b><small>{agent.contact||agent.userId}</small></td><td>{agent.applicationMessage||'—'}</td><td><b>{agent.status}</b><small>{agent.code||'No code yet'}</small><small>৳{agent.commissionBalance.toLocaleString()} BDT commission balance</small></td><td>{agent.referralCount}</td><td><input type="number" min="0" max="100" step="0.1" disabled={!can('agents:manage')} value={agent.commissionRate} onChange={e=>setAgents(old=>old.map(x=>x.id===agent.id?{...x,commissionRate:Number(e.target.value)}:x))}/></td><td><input maxLength={500} disabled={!can('agents:manage')} value={agent.reviewNote} onChange={e=>setAgents(old=>old.map(x=>x.id===agent.id?{...x,reviewNote:e.target.value}:x))} placeholder="Review note"/></td><td>{can('agents:manage')&&agent.status==='approved'&&<><input type="number" step="1" min="-1000000" max="1000000" value={agentAdjustments[agent.id]?.amount||''} onChange={e=>setAgentAdjustments(old=>({...old,[agent.id]:{amount:e.target.value,reason:old[agent.id]?.reason||''}}))} placeholder="+/- BDT"/><input value={agentAdjustments[agent.id]?.reason||''} onChange={e=>setAgentAdjustments(old=>({...old,[agent.id]:{amount:old[agent.id]?.amount||'',reason:e.target.value}}))} placeholder="Reason"/><button className="admin-unban" disabled={agentCommissionBusy===agent.id||!agentAdjustments[agent.id]?.amount||!agentAdjustments[agent.id]?.reason?.trim()} onClick={()=>adjustAgentCommission(agent)}>{agentCommissionBusy===agent.id?'Applying…':'Adjust balance'}</button></>}</td><td><button className="admin-unban" disabled={agentCommissionBusy==='history:'+agent.id} onClick={()=>loadAgentCommissionHistory(agent.id)}>History</button>{' '}{can('agents:manage')&&<button className="admin-unban" disabled={agentCommissionBusy==='payout:'+agent.id||agent.commissionBalance<1} onClick={()=>recordAgentPayout(agent)}>Record BDT payout</button>}{' '}{can('agents:manage')?<><button className="admin-primary" disabled={agentBusy===agent.id} onClick={()=>reviewAgent(agent,'approved')}>Approve</button>{' '}<button className="admin-danger" disabled={agentBusy===agent.id} onClick={()=>reviewAgent(agent,agent.status==='suspended'?'approved':'suspended')}>{agent.status==='suspended'?'Reactivate':'Suspend'}</button>{' '}<button className="admin-unban" disabled={agentBusy===agent.id} onClick={()=>reviewAgent(agent,'rejected')}>Reject</button></>:<span className="admin-muted">View only</span>}</td></tr>)}</tbody></table>{!agents.length&&<p className="admin-muted">No Agent applications.</p>}</div>{agentHistoryId&&<div className="admin-table-wrap" style={{marginTop:18}}><div className="admin-staff-heading"><div><h3>Commission ledger</h3><p>BDT commission credits, Admin adjustments and manually recorded payouts. A payout is recorded only after the external transfer has been completed and its reference is supplied.</p></div><button className="admin-refresh" onClick={()=>{setAgentHistoryId('');setAgentHistory([]);}}>Close</button></div><table><thead><tr><th>Amount</th><th>Balance after</th><th>Source</th><th>Reason</th><th>Status</th><th>Date</th></tr></thead><tbody>{agentHistory.map(item=><tr key={item.id}><td>৳{item.amount.toLocaleString()}</td><td>৳{item.balanceAfter.toLocaleString()}</td><td>{item.source}</td><td>{item.reason}</td><td>{item.status}</td><td>{item.createdAt?new Date(item.createdAt).toLocaleString():'—'}</td></tr>)}</tbody></table>{!agentHistory.length&&<p className="admin-muted">No commission ledger entries.</p>}</div>}</section>}
   {section==='support'&&can('support:view')&&<section className="admin-panel"><div className="admin-staff-heading"><div><h2>Customer support queue</h2><p>Review customer conversations, reply as Admin or Staff, and update ticket status.</p></div><button className="admin-refresh" onClick={load}>Refresh ↻</button></div><div className="admin-table-wrap"><table><thead><tr><th>Customer</th><th>Subject</th><th>Category</th><th>Status</th><th>Assigned to</th><th>Last activity</th><th>Action</th></tr></thead><tbody>{supportTickets.map(t=><tr key={t.id}><td><b>{t.userName}</b><small>{t.contact||t.userId}</small></td><td>{t.subject}</td><td>{t.category}</td><td>{t.status.replace('_',' ')}</td><td>{t.assigneeName||'Unassigned'}</td><td>{t.lastMessageAt?new Date(t.lastMessageAt).toLocaleString():'—'}</td><td><button className="admin-unban" disabled={supportBusy} onClick={()=>openSupport(t.id)}>Open conversation</button></td></tr>)}</tbody></table>{!supportTickets.length&&<p className="admin-muted">No support tickets.</p>}</div>{supportSelected&&<div className="admin-panel"><h2>{supportSelected.subject}</h2><p className="admin-muted">{supportSelected.userId} · {supportSelected.category}</p><div className="admin-support-messages">{supportMessages.map(m=><article key={m.id}><b>{m.senderType==='user'?'Customer':m.senderType==='staff'?'Staff':'Admin'}</b><p>{m.text}</p><small>{m.createdAt?new Date(m.createdAt).toLocaleString():'—'}</small></article>)}</div>{can('support:manage')&&<div className="admin-user-tools">{role==='admin'?<label>Assigned Staff<select value={supportAssignee} onChange={e=>setSupportAssignee(e.target.value)}><option value="">Unassigned</option>{supportStaff.filter(s=>s.isActive).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>:<button className="admin-unban" disabled={supportBusy} onClick={assignSupportToMe}>Assign to me</button>}<select value={supportStatus} onChange={e=>setSupportStatus(e.target.value)}><option value="open">Open</option><option value="in_progress">In progress</option><option value="waiting_user">Waiting for user</option><option value="closed">Closed</option></select><button className="admin-unban" disabled={supportBusy} onClick={updateSupportStatus}>Update status</button></div>}{can('support:reply')&&<form onSubmit={sendSupportReply}><label>Reply to customer</label><textarea required maxLength={2000} value={supportReply} onChange={e=>setSupportReply(e.target.value)} placeholder="Write a reply…"/><button className="admin-primary" disabled={supportBusy||!supportReply.trim()||supportSelected.status==='closed'}>{supportBusy?'Sending…':'Send reply'}</button></form>}</div>}</section>}
   {section==='rewards'&&can('rewards:view')&&<section className="admin-panel"><h2>Platform reward settings</h2><p>Changes apply to future reward claims and new registrations. Already completed coin transactions are not changed.</p><div className="admin-form-grid"><label>Daily base reward (coins)<input type="number" min="0" max="100000" step="1" disabled={!can('rewards:manage')} value={rewardSettings.dailyBaseCoins} onChange={e=>setRewardSettings(v=>({...v,dailyBaseCoins:Number(e.target.value)}))}/></label><label>7-day streak bonus (extra coins)<input type="number" min="0" max="100000" step="1" disabled={!can('rewards:manage')} value={rewardSettings.weeklyStreakBonusCoins} onChange={e=>setRewardSettings(v=>({...v,weeklyStreakBonusCoins:Number(e.target.value)}))}/></label><label>Referral signup reward (coins)<input type="number" min="0" max="100000" step="1" disabled={!can('rewards:manage')} value={rewardSettings.referralSignupBonusCoins} onChange={e=>setRewardSettings(v=>({...v,referralSignupBonusCoins:Number(e.target.value)}))}/></label><label>First OTP verification reward (coins)<input type="number" min="0" max="100000" step="1" disabled={!can('rewards:manage')} value={rewardSettings.otpVerificationBonusCoins} onChange={e=>setRewardSettings(v=>({...v,otpVerificationBonusCoins:Number(e.target.value)}))}/></label></div>{can('rewards:manage')&&<button className="admin-primary" disabled={rewardBusy} onClick={saveRewardSettings}>{rewardBusy?'Saving…':'Save reward settings'}</button>}</section>}
   {section==='gifts'&&can('gifts:view')&&<section className="admin-panel"><div className="admin-staff-heading"><div><h2>Virtual gift catalog</h2><p>Manage gift names, emoji, coin prices and availability. Existing sent gifts keep their original transaction details.</p></div>{can('gifts:manage')&&<button className="admin-primary" onClick={()=>setGiftItems(old=>[...old,{id:'gift-'+crypto.randomUUID().slice(0,8),name:'New gift',emoji:'🎁',coinCost:10,active:true}])}>+ Add gift</button>}</div><div className="admin-table-wrap"><table><thead><tr><th>ID</th><th>Name</th><th>Emoji</th><th>Coin cost</th><th>Active</th></tr></thead><tbody>{giftItems.map((gift,index)=><tr key={gift.id}><td><b>{gift.id}</b></td><td><input value={gift.name} disabled={!can('gifts:manage')} maxLength={50} onChange={e=>setGiftItems(old=>old.map((g,i)=>i===index?{...g,name:e.target.value}:g))}/></td><td><input value={gift.emoji} disabled={!can('gifts:manage')} maxLength={12} onChange={e=>setGiftItems(old=>old.map((g,i)=>i===index?{...g,emoji:e.target.value}:g))}/></td><td><input type="number" min="1" max="1000000" step="1" value={gift.coinCost} disabled={!can('gifts:manage')} onChange={e=>setGiftItems(old=>old.map((g,i)=>i===index?{...g,coinCost:Number(e.target.value)}:g))}/></td><td><input type="checkbox" checked={gift.active} disabled={!can('gifts:manage')} onChange={e=>setGiftItems(old=>old.map((g,i)=>i===index?{...g,active:e.target.checked}:g))}/></td></tr>)}</tbody></table></div>{can('gifts:manage')&&<button className="admin-primary" disabled={giftBusy||!giftItems.length} onClick={saveGifts}>{giftBusy?'Saving…':'Save gift catalog'}</button>}<div className="admin-form-grid"><label>Gift recipient Diamond share (%)<input type="number" min="0" max="100" step="0.1" value={giftSettings.recipientDiamondSharePercent} disabled={!can('gifts:manage')} onChange={e=>setGiftSettings({recipientDiamondSharePercent:Number(e.target.value)})}/></label></div><p className="admin-muted">Normal-user gifts credit this percentage of the coin gift value as Diamonds to the recipient. Guest gifts do not generate Diamonds. Set to 0 to disable recipient Diamond earnings.</p>{can('gifts:manage')&&<button className="admin-primary" disabled={giftSettingsBusy} onClick={saveGiftSettings}>{giftSettingsBusy?'Saving…':'Save Diamond share setting'}</button>}</section>}
   {section==='reports'&&can('reports:view')&&<section className="admin-panel">
    <div className="admin-staff-heading"><div><h2>Open user reports</h2><p>Review community reports. Banning a user revokes active login sessions.</p></div><button className="admin-refresh" onClick={load}>Refresh ↻</button></div>
    <div className="admin-table-wrap"><table><thead><tr><th>Reported user</th><th>Reporter</th><th>Reason / Details</th><th>Submitted</th><th>Moderation</th></tr></thead><tbody>
     {reports.map(item=><tr key={item.id}><td><b>{item.targetName}</b><small>{item.targetUserId}</small><small>{item.targetActive?'Active':'Banned'}</small></td><td>{item.reporterName}<small>{item.reporterId}</small></td><td><b>{item.reason}</b><small>{item.details||'No additional details'}</small></td><td>{item.createdAt?new Date(item.createdAt).toLocaleString():'—'}</td><td>{can('reports:review')?<><button className="admin-unban" disabled={reportBusy===item.id} onClick={()=>reviewReport(item.id,'reviewing')}>Reviewing</button>{' '}<button className="admin-danger" disabled={reportBusy===item.id} onClick={()=>reviewReport(item.id,'resolved','ban_24h')}>Ban 24h</button>{' '}<button className="admin-danger" disabled={reportBusy===item.id} onClick={()=>reviewReport(item.id,'resolved','ban_7d')}>Ban 7d</button>{' '}<button className="admin-danger" disabled={reportBusy===item.id} onClick={()=>reviewReport(item.id,'resolved','ban_permanent')}>Permanent ban</button>{' '}<button className="admin-unban" disabled={reportBusy===item.id} onClick={()=>reviewReport(item.id,'dismissed')}>Dismiss</button></>:<span className="admin-muted">View only</span>}</td></tr>)}
    </tbody></table>{!reports.length&&<p className="admin-muted">No open reports.</p>}</div>
   </section>}


   {section==='live'&&can('reports:view')&&<section className="admin-panel">
    <div className="admin-staff-heading"><div><h2>Live room oversight</h2><p>Review active room presence, inspect viewers, remove participants and terminate rooms that violate platform rules. LiveKit media controls are available when the backend media server is configured.</p></div><button className="admin-refresh" onClick={load}>Refresh ↻</button></div>
    <div className="admin-table-wrap"><table><thead><tr><th>Room / Host</th><th>Category</th><th>Viewers</th><th>Started</th><th>Action</th></tr></thead><tbody>
     {liveRooms.map(room=><tr key={room.id}><td><b>{room.title}</b><small>{room.hostName} · {room.hostId}</small></td><td>{room.category}</td><td>{room.viewerCount}</td><td>{room.startedAt?new Date(room.startedAt).toLocaleString():'—'}</td><td><button className="admin-unban" disabled={liveBusy==='participants:'+room.id} onClick={()=>loadLiveParticipants(room.id)}>View viewers</button>{' '}{can('reports:review')?<button className="admin-danger" disabled={liveBusy===room.id} onClick={async()=>{if(!window.confirm('Terminate this live room?'))return;setLiveBusy(room.id);try{await request('/live/rooms/'+room.id+'/terminate',{method:'POST',body:'{}'});setLiveRooms(old=>old.filter(x=>x.id!==room.id));if(liveSelectedRoom===room.id){setLiveSelectedRoom('');setLiveParticipants([]);}}catch(e){setError(e instanceof Error?e.message:'Could not terminate live room');}finally{setLiveBusy('');}}}>Terminate room</button>:<span className="admin-muted">View only</span>}</td></tr>)}
    </tbody></table>{!liveRooms.length&&<p className="admin-muted">No active live rooms.</p>}</div>
    <div className="admin-staff-heading"><div><h2>Scheduled Live events</h2><p>Review upcoming creator events and cancel events that violate platform rules.</p></div></div>
    <div className="admin-table-wrap"><table><thead><tr><th>Event / Host</th><th>Category</th><th>Scheduled</th><th>Status</th><th>Action</th></tr></thead><tbody>{liveEventsAdmin.map(event=><tr key={event.id}><td><b>{event.title}</b><small>{event.hostName} · {event.contact||event.hostId}</small>{event.description&&<small>{event.description}</small>}</td><td>{event.category}</td><td>{event.scheduledAt?new Date(event.scheduledAt).toLocaleString():'—'}</td><td>{event.status}</td><td>{can('reports:review')&&event.status==='scheduled'?<button className="admin-danger" disabled={liveBusy===event.id} onClick={async()=>{if(!window.confirm('Cancel this scheduled Live event?'))return;setLiveBusy(event.id);try{await request('/live/events/'+event.id+'/cancel',{method:'POST',body:'{}'});setLiveEventsAdmin(old=>old.filter(x=>x.id!==event.id));}catch(e){setError(e instanceof Error?e.message:'Could not cancel event');}finally{setLiveBusy('');}}}>Cancel event</button>:<span className="admin-muted">—</span>}</td></tr>)}</tbody></table>{!liveEventsAdmin.length&&<p className="admin-muted">No scheduled or live events.</p>}</div>
    {liveSelectedRoom&&<div className="admin-table-wrap" style={{marginTop:18}}><div className="admin-staff-heading"><div><h2>Room participants</h2><p>Active viewer presence for room {liveSelectedRoom}. {liveMediaAvailable?'LiveKit media moderation is available.':'Media server is not configured.'}</p></div><button className="admin-refresh" onClick={()=>{setLiveSelectedRoom('');setLiveParticipants([]);}}>Close</button></div><table><thead><tr><th>Viewer</th><th>Account</th><th>Joined</th><th>Action</th></tr></thead><tbody>{liveParticipants.map(person=><tr key={person.id}><td><b>{person.name}</b><small>{person.id}</small></td><td>{person.accountType}</td><td>{person.joinedAt?new Date(person.joinedAt).toLocaleString():'—'}</td><td>{can('reports:review')?<button className="admin-danger" disabled={!liveMediaAvailable||liveBusy==='remove:'+person.id} onClick={()=>removeLiveParticipant(liveSelectedRoom,person)}>Remove viewer</button>:<span className="admin-muted">View only</span>}</td></tr>)}</tbody></table>{!liveParticipants.length&&<p className="admin-muted">No active viewers in this room.</p>}</div>}
    <div className="admin-staff-heading"><div><h2>Pending live reports</h2><p>Review reports submitted against live rooms.</p></div></div>
    <div className="admin-table-wrap"><table><thead><tr><th>Host / Room</th><th>Reporter</th><th>Reason</th><th>Submitted</th><th>Review</th></tr></thead><tbody>
     {liveReports.map(report=><tr key={report.id}><td><b>{report.hostName}</b><small>Room {report.roomId}</small></td><td>{report.reporterName}</td><td>{report.reason}</td><td>{report.createdAt?new Date(report.createdAt).toLocaleString():'—'}</td><td>{can('reports:review')?<><button className="admin-unban" disabled={liveBusy===report.id} onClick={async()=>{setLiveBusy(report.id);try{await request('/live/reports/'+report.id,{method:'PATCH',body:JSON.stringify({status:'reviewed'})});setLiveReports(old=>old.filter(x=>x.id!==report.id));}catch(e){setError(e instanceof Error?e.message:'Could not review report');}finally{setLiveBusy('');}}}>Mark reviewed</button>{' '}<button className="admin-unban" disabled={liveBusy===report.id} onClick={async()=>{setLiveBusy(report.id);try{await request('/live/reports/'+report.id,{method:'PATCH',body:JSON.stringify({status:'dismissed'})});setLiveReports(old=>old.filter(x=>x.id!==report.id));}catch(e){setError(e instanceof Error?e.message:'Could not dismiss report');}finally{setLiveBusy('');}}}>Dismiss</button>{' '}<button className="admin-danger" disabled={liveBusy===report.id} onClick={async()=>{if(!window.confirm('Terminate the reported live room?'))return;setLiveBusy(report.roomId);try{await request('/live/rooms/'+report.roomId+'/terminate',{method:'POST',body:'{}'});await request('/live/reports/'+report.id,{method:'PATCH',body:JSON.stringify({status:'reviewed',note:'Room terminated during moderation'})});setLiveRooms(old=>old.filter(x=>x.id!==report.roomId));setLiveReports(old=>old.filter(x=>x.id!==report.id));}catch(e){setError(e instanceof Error?e.message:'Could not moderate live room');}finally{setLiveBusy('');}}}>Terminate room</button></>:<span className="admin-muted">View only</span>}</td></tr>)}
    </tbody></table>{!liveReports.length&&<p className="admin-muted">No pending live reports.</p>}</div>
   </section>}
   {section==='staff'&&role==='admin'&&<section className="admin-panel">
    <div className="admin-staff-heading"><div><h2>Staff accounts</h2><p>Create staff accounts and control their access to Admin Panel.</p></div><button className="admin-primary" onClick={openCreateStaff}>+ Create Staff</button></div>
    <div className="admin-table-wrap"><table><thead><tr><th>Staff</th><th>Permissions</th><th>Status</th><th>Action</th></tr></thead><tbody>
     {staff.map(s=><tr key={s.id}>
      <td><b>{s.name}</b><small>{s.email}</small></td>
      <td>{(s.permissions||[]).length} permissions</td>
      <td><i className={s.isActive?'status-on':'status-off'}/>{s.isActive?'Active':'Inactive'}</td>
      <td><button className="admin-unban" onClick={()=>openEditStaff(s)}>Edit</button></td>
     </tr>)}
    </tbody></table>{!staff.length&&<p className="admin-muted">No Staff accounts created yet.</p>}</div>
   </section>}


   {section==='guest'&&role==='admin'&&<section className="admin-panel admin-guest-settings">
    <div className="admin-staff-heading">
     <div><h2>Guest Account Settings</h2>
      <p>Control Guest access, capabilities, session duration and usage limits. All permissions are disabled by default.</p>
     </div>
     <button className="admin-primary" disabled={guestBusy} onClick={saveGuestSettings}>{guestBusy?'Saving…':'Save Guest Settings'}</button>
    </div>

    <div className="admin-guest-master">
     <label><input type="checkbox" checked={guestSettings.guestEnabled}
      onChange={e=>setGuestSettings(old=>({...old,guestEnabled:e.target.checked}))}/>
      <span><b>Enable Guest Accounts</b><small>Allow visitors to create temporary Guest accounts.</small></span>
     </label>
     <label><input type="checkbox" checked={guestSettings.upgradeEnabled}
      onChange={e=>setGuestSettings(old=>({...old,upgradeEnabled:e.target.checked}))}/>
      <span><b>Allow Upgrade to Full Account</b><small>Allow Guests to convert their temporary account into a full account using email or phone and a password.</small></span>
     </label>
    </div>

    <h3>Guest Permissions</h3>
    <p>Each capability is independently controlled. Disabled permissions must be rejected by the backend.</p>
    <div className="admin-guest-grid">
     {GUEST_PERMISSION_LABELS.map(item=><label className="admin-permission" key={item.id}>
      <input type="checkbox" checked={guestSettings.permissions[item.id]}
       onChange={e=>updateGuestPermission(item.id,e.target.checked)}/>
      <span><b>{item.label}</b><small>{item.description}</small></span>
     </label>)}
    </div>

    <h3>Session & Usage Limits</h3>
    <div className="admin-guest-limits">
     <label>Session duration (minutes)
      <input type="number" min="5" max="10080" value={guestSettings.sessionDurationMinutes}
       onChange={e=>setGuestSettings(old=>({...old,sessionDurationMinutes:Number(e.target.value)}))}/>
     </label>
     <label>Profiles per day
      <input type="number" min="0" max="100000" value={guestSettings.maxProfilesPerDay}
       onChange={e=>setGuestSettings(old=>({...old,maxProfilesPerDay:Number(e.target.value)}))}/>
     </label>
     <label>Messages per minute
      <input type="number" min="0" max="1000" value={guestSettings.maxMessagesPerMinute}
       onChange={e=>setGuestSettings(old=>({...old,maxMessagesPerMinute:Number(e.target.value)}))}/>
     </label>
     <label>Messages per day
      <input type="number" min="0" max="100000" value={guestSettings.maxMessagesPerDay}
       onChange={e=>setGuestSettings(old=>({...old,maxMessagesPerDay:Number(e.target.value)}))}/>
     </label>
     <label>Requests per minute
      <input type="number" min="1" max="10000" value={guestSettings.maxRequestsPerMinute}
       onChange={e=>setGuestSettings(old=>({...old,maxRequestsPerMinute:Number(e.target.value)}))}/>
     </label>
    </div>
    <p className="admin-muted">Follow, virtual gifts and the separate Guest wallet APIs are now available. Audio/video calling and live streaming remain disabled until their dedicated real-time services are implemented. Guest coins cannot be recharged by Guests; Super Admin coin adjustments are handled separately.</p>
    <div className="admin-guest-wallet">
     <h3>Guest Wallet Management</h3>
     <p>Only Super Admin can credit or debit a Guest wallet. Enter a positive amount to credit or a negative amount to deduct coins.</p>
     <form onSubmit={adjustGuestCoins}>
      <label>Guest account
       <select required value={guestWalletId} onChange={e=>{setGuestWalletId(e.target.value);setGuestCoinKey(crypto.randomUUID());}}>
        <option value="">Select Guest account</option>
        {guestAccounts.map(g=><option key={g.id} value={g.id}>{g.displayName} · {g.id.slice(-8)} · {g.balance.toLocaleString()} coins</option>)}
       </select>
      </label>
      <label>Coin amount (+ credit / − debit)
       <input type="number" step="1" min="-1000000" max="1000000" required value={guestCoinAmount} onChange={e=>setGuestCoinAmount(e.target.value)}/>
      </label>
      <label>Reason
       <input required maxLength={300} value={guestCoinReason} onChange={e=>setGuestCoinReason(e.target.value)} placeholder="Reason for adjustment"/>
      </label>
      <button className="admin-primary" disabled={guestCoinBusy||!guestWalletId||!guestCoinAmount||Number(guestCoinAmount)===0||!guestCoinReason.trim()} onClick={()=>{if(!guestCoinKey)setGuestCoinKey(crypto.randomUUID());}}>{guestCoinBusy?'Applying…':'Apply Guest coin adjustment'}</button>
     </form>
     <div className="admin-table-wrap"><table><thead><tr><th>Guest</th><th>Status</th><th>Expires</th><th>Guest coins</th></tr></thead><tbody>
      {guestAccounts.map(g=><tr key={g.id}><td><b>{g.displayName}</b><small>{g.id}</small></td><td>{g.isActive?'Active':'Inactive'}</td><td>{g.expiresAt?new Date(g.expiresAt).toLocaleString():'—'}</td><td>{g.balance.toLocaleString()}</td></tr>)}
     </tbody></table>{!guestAccounts.length&&<p className="admin-muted">No Guest accounts have been created yet.</p>}</div>
    </div>
    <button className="admin-primary" disabled={guestBusy} onClick={saveGuestSettings}>{guestBusy?'Saving…':'Save Guest Settings'}</button>
   </section>}

   {staffModal&&<div className="admin-modal-backdrop"><form className="admin-modal admin-staff-modal" onSubmit={saveStaff}>
    <h2>{editingStaff?'Edit Staff account':'Create Staff account'}</h2>
    <label>Full name</label><input required maxLength={100} value={staffName} onChange={e=>setStaffName(e.target.value)}/>
    <label>Email</label><input type="email" required value={staffEmail} onChange={e=>setStaffEmail(e.target.value)}/>
    <label>{editingStaff?'New password (leave blank to keep current password)':'Password'}</label>
    <input type="password" minLength={8} required={!editingStaff} autoComplete="new-password" value={staffPassword} onChange={e=>setStaffPassword(e.target.value)} placeholder={editingStaff?'Optional':'At least 8 characters'}/>
    <div className="admin-permissions"><h3>Staff permissions</h3><p>Only selected permissions will be available to this Staff account.</p>
     {PERMISSIONS.map(p=><label className="admin-permission" key={p.id}>
      <input type="checkbox" checked={staffPermissions.includes(p.id)} onChange={()=>togglePermission(p.id)}/>
      <span><b>{p.label}</b><small>{p.description}</small></span>
     </label>)}
    </div>
    <label className="admin-staff-active"><input type="checkbox" checked={staffActive} onChange={e=>setStaffActive(e.target.checked)}/> Staff account active</label>
    <div><button type="button" className="admin-cancel" disabled={staffBusy} onClick={()=>setStaffModal(false)}>Cancel</button><button className="admin-unban" disabled={staffBusy}>{staffBusy?'Saving…':editingStaff?'Save changes':'Create Staff'}</button></div>
   </form></div>}

   {deleteUser&&<div className="admin-modal-backdrop"><form className="admin-modal" onSubmit={e=>{e.preventDefault();removeUser();}}>
    <h2>Delete user permanently?</h2><p>This permanently removes <b>{deleteUser.displayName||deleteUser.email||deleteUser.id}</b>, their login sessions and coin transaction records. This cannot be undone.</p>
    <label>Type DELETE to confirm</label><input required autoComplete="off" value={deleteConfirm} onChange={e=>setDeleteConfirm(e.target.value)} placeholder="DELETE"/>
    <div><button type="button" className="admin-cancel" disabled={deleteBusy} onClick={()=>{setDeleteUser(null);setDeleteConfirm('');}}>Cancel</button><button className="admin-danger" disabled={deleteBusy||deleteConfirm!=='DELETE'}>{deleteBusy?'Deleting…':'Delete permanently'}</button></div>
   </form></div>}

   {virtualModal&&<div className="admin-modal-backdrop"><form className="admin-modal" onSubmit={createVirtualAccount}><h2>Create disclosed platform account</h2><p>This creates an account visibly labelled as AI, Virtual or Official. It does not create an AI runtime or human identity.</p><label>Display name</label><input required minLength={2} maxLength={60} value={virtualName} onChange={e=>setVirtualName(e.target.value)} placeholder="Account display name"/><label>Account designation</label><select value={virtualKind} onChange={e=>setVirtualKind(e.target.value)}><option value="ai">AI account</option><option value="virtual">Virtual account</option><option value="official">Official account</option></select><label>Public bio</label><textarea maxLength={500} value={virtualBio} onChange={e=>setVirtualBio(e.target.value)} placeholder="Clearly disclose what this account represents"/><div><button type="button" className="admin-cancel" onClick={()=>setVirtualModal(false)}>Cancel</button><button className="admin-primary" disabled={virtualBusy||virtualName.trim().length<2}>{virtualBusy?'Creating…':'Create account'}</button></div></form></div>}
   {diamondId&&<div className="admin-modal-backdrop"><form className="admin-modal" onSubmit={adjustDiamonds}><h2>Adjust Diamond balance</h2><p>Use a positive number to add Diamonds or a negative number to deduct them. Every adjustment is recorded in the Diamond ledger.</p><label>Amount (+/-)</label><input type="number" step="1" min="-1000000" max="1000000" required value={diamondAmount} onChange={e=>setDiamondAmount(e.target.value)}/><label>Reason</label><textarea required minLength={1} maxLength={500} value={diamondReason} onChange={e=>setDiamondReason(e.target.value)} placeholder="Explain this adjustment"/><div><button type="button" className="admin-cancel" onClick={()=>setDiamondId('')}>Cancel</button><button className="admin-unban" disabled={diamondBusy||!Number(diamondAmount)}>{diamondBusy?'Saving…':'Confirm adjustment'}</button></div></form></div>}
   {coinId&&<div className="admin-modal-backdrop"><form className="admin-modal" onSubmit={adjustCoins}>
    <h2>Adjust combined coin balance</h2><p>Use a positive number to add coins or a negative number to deduct coins.</p>
    <label>Amount (+/-)</label><input type="number" step="1" min="-1000000" max="1000000" required value={coinAmount} onChange={e=>setCoinAmount(e.target.value)}/>
    <label>Reason</label><textarea required minLength={1} maxLength={500} value={coinReason} onChange={e=>setCoinReason(e.target.value)} placeholder="Explain this adjustment"/>
    <div><button type="button" className="admin-cancel" onClick={()=>setCoinId('')}>Cancel</button><button className="admin-unban" disabled={coinBusy||!Number(coinAmount)}>{coinBusy?'Saving…':'Confirm adjustment'}</button></div>
   </form></div>}

   {banId&&<div className="admin-modal-backdrop"><form className="admin-modal" onSubmit={e=>{e.preventDefault();ban();}}>
    <h2>Ban user</h2><label>Duration</label><select value={banMinutes} onChange={e=>setBanMinutes(e.target.value)}><option value="60">1 hour</option><option value="1440">24 hours</option><option value="10080">7 days</option><option value="43200">30 days</option><option value="permanent">Permanent</option></select>
    <label>Reason</label><textarea value={banReason} onChange={e=>setBanReason(e.target.value)} maxLength={500} placeholder="Reason for moderation"/>
    <div><button type="button" className="admin-cancel" onClick={()=>setBanId('')}>Cancel</button><button className="admin-danger">Confirm ban</button></div>
   </form></div>}
  </main>
 </div>;
}
