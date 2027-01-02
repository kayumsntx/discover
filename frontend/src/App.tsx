import {useEffect,useRef,useState} from 'react';
import countries from 'i18n-iso-countries';
import enLocale from 'i18n-iso-countries/langs/en.json';
import {Compass,Shuffle,MessageCircle,Wallet,User,Search,Sun,Moon,Phone,Video,ArrowLeft,LogOut,Radio,Camera,LifeBuoy,Bookmark,Star,ExternalLink} from 'lucide-react';
type Profile={matchScore?:number;matchReasons?:string[];id:string;accountKind?:'human'|'ai'|'virtual'|'official';userId?:string;referralCode?:string;referralCount?:number;audioCallRate?:number;videoCallRate?:number;verified?:boolean;verificationStatus?:'unverified'|'pending'|'verified'|'rejected';displayName:string;avatarUrl:string;gender:'male'|'female'|'other';country:string;language:string;bio:string;level:string;isOnline:boolean;isLive:boolean};
type ChatMessage={id:string;from:string;to:string;text:string;sentAt:number;seenAt:number|null};
type ChatGroup={id:string;name:string;ownerId:string;memberIds:string[];members:{id:string;publicId:string;displayName:string;avatarUrl:string;verified:boolean}[];lastMessage?:{text:string;senderId:string;createdAt:string}|null;lastMessageAt:string};
type GroupChatMessage={id:string;groupId:string;senderId:string;text:string;createdAt:string};
type LiveRoom={id:string;hostId:string;hostName:string;hostAvatar?:string;title:string;category:string;viewerCount:number;startedAt:string|null;mediaAvailable:boolean;mediaProvider?:string};
type LiveEvent={id:string;hostId:string;hostName?:string;hostAvatar?:string;title:string;category:string;description:string;scheduledAt:string;status:string;roomId:string|null;startedAt:string|null;endedAt?:string|null};
type CoinTransaction={_id:string;amount:number;balanceAfter:number;type?:string;reason?:string;description?:string;source?:string;createdAt:string};
type ProfileVisit={id:string;displayName:string;avatarUrl:string;lastViewedAt:string};
type ProfilePrivacy={visibility:'public'|'followers'|'private';allowProfileVisits:boolean};
type DailyRewardStatus={claimedToday:boolean;todayReward:number;streak:number;lastClaimDay:string|null};
type ReceivedGift={id:string;giftId:string;giftName:string;quantity:number;totalCoins:number;diamondReward:number;senderName:string;senderAvatar:string;createdAt:string|null};
type SupportTicket={id:string;subject:string;category:string;status:string;createdAt:string|null;lastMessageAt:string|null};
type SupportMessage={id:string;senderType:string;text:string;createdAt:string|null};
type AgentSummary={status:string;code:string;commissionRate:number;referralCount:number;commissionBalance:number;reviewNote:string;createdAt:string|null;transactions?:{id:string;amount:number;balanceAfter:number;reason:string;source?:string;status?:string;createdAt:string|null}[]};
type WithdrawalItem={id:string;amount:number;feeCoins:number;netCoins:number;payoutMethod:string;payoutAccount:string;status:string;reviewNote:string;createdAt:string|null};
type WithdrawalEligibility={eligible:boolean;balance:number;settings:{minimumCoins:number;maximumCoins:number;feePercent:number};checks:{key:string;label:string;passed:boolean}[]};
type UserSession={id:string;createdAt:string|null;expiresAt:string;current:boolean};
type RechargeRequest={id:string;method:string;amountBdt:number;coinsCredited:number;status:string;transactionReference:string;reviewNote:string;createdAt:string|null};
type PaymentSettings={manualBdtEnabled:boolean;coinsPerBdt:number;minimumBdt:number;maximumBdt:number;methods:string[];instructions:string;binancePayEnabled:boolean;binancePayConfigured:boolean;binancePayCoinsPerUsdt:number;binancePayMinimumUsdt:number;binancePayMaximumUsdt:number;binancePaySupportedCurrencies:string[]};
type BinancePayOrder={id:string;merchantTradeNo:string;amountUsdt:number;coinsToCredit:number;status:string;checkoutUrl:string;expiresAt:string|null;createdAt?:string|null};
type PlatformConfig={discoverEnabled:boolean;randomsEnabled:boolean;chatEnabled:boolean;walletEnabled:boolean;liveEnabled:boolean;supportEnabled:boolean;maintenanceMode:boolean;maintenanceMessage:string};
type AdCampaign={id:string;title:string;body:string;imageUrl:string;targetUrl:string};
type CatalogListing={id:string;title:string;slug:string;description:string;category:'app'|'website'|'tool';targetUrl:string;imageUrl:string;tags:string[];bookmarked:boolean;averageRating:number;reviewCount:number};
type GuestPermission='discover'|'randoms'|'profileViewing'|'search'|'follow'|'chat'|'audioCalls'|'videoCalls'|'liveViewing'|'liveHosting'|'gifts'|'coins'|'profileEditing'|'imageUploads';
const API='/api';
countries.registerLocale(enLocale);
const COUNTRY_OPTIONS=Object.keys(countries.getAlpha2Codes())
 .map(code=>({code,name:countries.getName(code,'en')||code}))
 .sort((a,b)=>a.name.localeCompare(b.name));
function toLocalDateTimeInput(date:Date){return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);}
function countryCode(value?:string){
 if(!value)return '';
 const v=value.trim();
 const byCode=COUNTRY_OPTIONS.find(c=>c.code===v.toUpperCase());
 if(byCode)return byCode.code;
 return COUNTRY_OPTIONS.find(c=>c.name.toLowerCase()===v.toLowerCase())?.code||'';
}
function countryLabel(value?:string){
 if(!value)return 'Not set';
 const item=COUNTRY_OPTIONS.find(c=>c.code===value.toUpperCase())||
  COUNTRY_OPTIONS.find(c=>c.name.toLowerCase()===value.toLowerCase());
 if(!item)return value;
 const flag=String.fromCodePoint(...[...item.code].map(ch=>127397+ch.charCodeAt(0)));
 return `${flag} ${item.name}`;
}
export default function App(){
 const [page,setPage]=useState('Discover'),[dark,setDark]=useState(true),[query,setQuery]=useState('');
 const [token,setToken]=useState(()=>localStorage.getItem('discover_token')||''),[me,setMe]=useState<Profile|null>(null),[profiles,setProfiles]=useState<Profile[]>([]);
 const [platformConfig,setPlatformConfig]=useState<PlatformConfig>({discoverEnabled:true,randomsEnabled:true,chatEnabled:true,walletEnabled:true,liveEnabled:false,supportEnabled:true,maintenanceMode:false,maintenanceMessage:'Discover is temporarily under maintenance.'});
 const [mode,setMode]=useState<'login'|'register'>('register'),[identity,setIdentity]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [authScreen,setAuthScreen]=useState<'welcome'|'form'>('welcome');
 const [accountType,setAccountType]=useState<'user'|'guest'>('user');
 const [guestPermissions,setGuestPermissions]=useState<Partial<Record<GuestPermission,boolean>>>({});
 const [guestExpiresAt,setGuestExpiresAt]=useState<string|null>(null);
 const [guestUpgradeEnabled,setGuestUpgradeEnabled]=useState(false);
 const [upgradeEmail,setUpgradeEmail]=useState(''),[upgradePhone,setUpgradePhone]=useState(''),[upgradePassword,setUpgradePassword]=useState('');
 const [guestActionBusy,setGuestActionBusy]=useState(false);
 const [otpChannel,setOtpChannel]=useState<'email'|'phone'>('email'),[otpCode,setOtpCode]=useState(''),[otpEmail,setOtpEmail]=useState(''),[otpPhone,setOtpPhone]=useState(''),[otpEmailVerified,setOtpEmailVerified]=useState(false),[otpPhoneVerified,setOtpPhoneVerified]=useState(false),[otpRewardClaimed,setOtpRewardClaimed]=useState(false),[otpBusy,setOtpBusy]=useState(false),[otpNotice,setOtpNotice]=useState('');
 const [verificationStatus,setVerificationStatus]=useState<'unverified'|'pending'|'verified'|'rejected'>('unverified'),[verificationNote,setVerificationNote]=useState(''),[verificationOrdinary,setVerificationOrdinary]=useState<File|null>(null),[verificationLive,setVerificationLive]=useState<File|null>(null),[verificationBusy,setVerificationBusy]=useState(false);
 const [randomGender,setRandomGender]=useState(''),[randomCountry,setRandomCountry]=useState(''),[randomLanguage,setRandomLanguage]=useState(''),[randomSeen,setRandomSeen]=useState<string[]>([]),[randomBusy,setRandomBusy]=useState(false),[randomMatches,setRandomMatches]=useState<Profile[]>([]),[randomMatchesBusy,setRandomMatchesBusy]=useState(false);
 const [name,setName]=useState(''),[birthday,setBirthday]=useState(''),[phone,setPhone]=useState(''),[referralCode,setReferralCode]=useState(()=>new URLSearchParams(location.search).get('ref')||''),[country,setCountry]=useState(''),[language,setLanguage]=useState('English'),[bio,setBio]=useState(''),[gender,setGender]=useState('other'),[avatarFile,setAvatarFile]=useState<File|null>(null),[avatarPreview,setAvatarPreview]=useState(''),[selected,setSelected]=useState<Profile|null>(null),[chat,setChat]=useState<Profile|null>(null),[live,setLive]=useState<Profile|null>(null);
 const [chatMessages,setChatMessages]=useState<ChatMessage[]>([]);
 const [chatGroups,setChatGroups]=useState<ChatGroup[]>([]),[activeGroup,setActiveGroup]=useState<ChatGroup|null>(null),[groupMessages,setGroupMessages]=useState<GroupChatMessage[]>([]),[groupName,setGroupName]=useState(''),[groupMemberIds,setGroupMemberIds]=useState(''),[groupDraft,setGroupDraft]=useState(''),[groupInviteIds,setGroupInviteIds]=useState(''),[groupBusy,setGroupBusy]=useState(false),[groupNotice,setGroupNotice]=useState('');
 const activeGroupIdRef=useRef('');
 const [liveRooms,setLiveRooms]=useState<LiveRoom[]>([]),[liveRoom,setLiveRoom]=useState<LiveRoom|null>(null),[liveRoomTitle,setLiveRoomTitle]=useState(''),[liveRoomCategory,setLiveRoomCategory]=useState('General'),[liveBusy,setLiveBusy]=useState(false),[liveNotice,setLiveNotice]=useState('');
 const [liveEvents,setLiveEvents]=useState<LiveEvent[]>([]),[myLiveEvents,setMyLiveEvents]=useState<LiveEvent[]>([]),[liveEventTitle,setLiveEventTitle]=useState(''),[liveEventCategory,setLiveEventCategory]=useState('General'),[liveEventDescription,setLiveEventDescription]=useState(''),[liveEventScheduledAt,setLiveEventScheduledAt]=useState(toLocalDateTimeInput(new Date(Date.now()+60*60*1000))),[liveEventBusy,setLiveEventBusy]=useState(false),[liveEventNotice,setLiveEventNotice]=useState('');
 const [liveMediaStatus,setLiveMediaStatus]=useState('Media is not connected.'),liveLocalVideoRef=useRef<HTMLVideoElement|null>(null),liveRemoteContainerRef=useRef<HTMLDivElement|null>(null),liveKitRoomRef=useRef<any>(null);
 const [liveCameraEnabled,setLiveCameraEnabled]=useState(false),[liveMicrophoneEnabled,setLiveMicrophoneEnabled]=useState(false);
 const [chatDraft,setChatDraft]=useState('');
 const [chatConnected,setChatConnected]=useState(false);
 const [chatError,setChatError]=useState('');
 const [peerProfiles,setPeerProfiles]=useState<Record<string,Profile>>({});
 const [clock,setClock]=useState(Date.now());
 const [walletBalance,setWalletBalance]=useState(0),[walletDiamondBalance,setWalletDiamondBalance]=useState(0),[walletTransactions,setWalletTransactions]=useState<CoinTransaction[]>([]),[diamondTransactions,setDiamondTransactions]=useState<{id:string;amount:number;balanceAfter:number;type:string;reason:string;createdAt:string|null}[]>([]),[walletLoading,setWalletLoading]=useState(false),[walletError,setWalletError]=useState('');
 const [dailyReward,setDailyReward]=useState<DailyRewardStatus>({claimedToday:false,todayReward:10,streak:0,lastClaimDay:null}),[dailyRewardBusy,setDailyRewardBusy]=useState(false),[dailyRewardNotice,setDailyRewardNotice]=useState('');
 const [userSessions,setUserSessions]=useState<UserSession[]>([]),[sessionsBusy,setSessionsBusy]=useState(false),[sessionsNotice,setSessionsNotice]=useState('');
 const [paymentSettings,setPaymentSettings]=useState<PaymentSettings|null>(null),[rechargeRequests,setRechargeRequests]=useState<RechargeRequest[]>([]),[rechargeAmount,setRechargeAmount]=useState(''),[rechargeMethod,setRechargeMethod]=useState('bkash'),[rechargeSender,setRechargeSender]=useState(''),[rechargeReference,setRechargeReference]=useState(''),[rechargeBusy,setRechargeBusy]=useState(false),[rechargeNotice,setRechargeNotice]=useState('');
 const [binanceOrders,setBinanceOrders]=useState<BinancePayOrder[]>([]),[binanceAmount,setBinanceAmount]=useState(''),[binanceBusy,setBinanceBusy]=useState(false),[binanceNotice,setBinanceNotice]=useState('');
 const [withdrawalEligibility,setWithdrawalEligibility]=useState<WithdrawalEligibility|null>(null),[withdrawalRequests,setWithdrawalRequests]=useState<WithdrawalItem[]>([]),[withdrawalAmount,setWithdrawalAmount]=useState(''),[withdrawalMethod,setWithdrawalMethod]=useState('bkash'),[withdrawalAccount,setWithdrawalAccount]=useState(''),[withdrawalBusy,setWithdrawalBusy]=useState(false),[withdrawalNotice,setWithdrawalNotice]=useState('');
 const [audioCallRate,setAudioCallRate]=useState(10),[videoCallRate,setVideoCallRate]=useState(25),[callRateBusy,setCallRateBusy]=useState(false),[callRateNotice,setCallRateNotice]=useState('');
 const [profilePrivacy,setProfilePrivacy]=useState<ProfilePrivacy>({visibility:'public',allowProfileVisits:true}),[privacyBusy,setPrivacyBusy]=useState(false),[privacyNotice,setPrivacyNotice]=useState('');
 const [profileVisits,setProfileVisits]=useState<ProfileVisit[]>([]),[profileVisitsBusy,setProfileVisitsBusy]=useState(false);
 const [receivedGifts,setReceivedGifts]=useState<ReceivedGift[]>([]),[receivedGiftsBusy,setReceivedGiftsBusy]=useState(false);
 const [agentSummary,setAgentSummary]=useState<AgentSummary|null>(null),[agentApplyMessage,setAgentApplyMessage]=useState(''),[agentBusy,setAgentBusy]=useState(false),[agentNotice,setAgentNotice]=useState('');
 const [supportTickets,setSupportTickets]=useState<SupportTicket[]>([]),[supportMessages,setSupportMessages]=useState<SupportMessage[]>([]),[supportActive,setSupportActive]=useState<SupportTicket|null>(null),[supportSubject,setSupportSubject]=useState(''),[supportCategory,setSupportCategory]=useState('general'),[supportDraft,setSupportDraft]=useState(''),[supportBusy,setSupportBusy]=useState(false),[supportLoading,setSupportLoading]=useState(false),[supportError,setSupportError]=useState('');
 const [notificationItems,setNotificationItems]=useState<{id:string;type:string;message:string;actorId:string;actorName:string;avatarUrl:string;read:boolean;createdAt:string}[]>([]),[notificationUnread,setNotificationUnread]=useState(0),[followListType,setFollowListType]=useState<'followers'|'following'>('followers'),[followListUsers,setFollowListUsers]=useState<{id:string;displayName:string;avatarUrl:string}[]>([]),[followListBusy,setFollowListBusy]=useState(false);
 const [isBlocked,setIsBlocked]=useState(false),[isFollowing,setIsFollowing]=useState(false),[followerCount,setFollowerCount]=useState(0),[followingCount,setFollowingCount]=useState(0);
 const [giftCatalog,setGiftCatalog]=useState<{id:string;name:string;coinCost:number;emoji:string}[]>([]);
 const [adCampaigns,setAdCampaigns]=useState<AdCampaign[]>([]);
 const [catalogListings,setCatalogListings]=useState<CatalogListing[]>([]),[catalogSavedOnly,setCatalogSavedOnly]=useState(false),[catalogCategory,setCatalogCategory]=useState('all'),[catalogQuery,setCatalogQuery]=useState(''),[catalogBusy,setCatalogBusy]=useState(false),[catalogMessage,setCatalogMessage]=useState(''),[catalogReview,setCatalogReview]=useState<{id:string;rating:number;comment:string}|null>(null);
 const [giftQuantity,setGiftQuantity]=useState(1),[featureBusy,setFeatureBusy]=useState(false),[featureMessage,setFeatureMessage]=useState('');
 const [callInfo,setCallInfo]=useState<{id:string;peerId:string;kind:'audio'|'video';status:'incoming'|'ringing'|'active'|'finished';rate:number;message?:string;chargedCoins?:number;billedMinutes?:number}|null>(null);
 const [callBusy,setCallBusy]=useState(false);
 const callInfoRef=useRef<typeof callInfo>(null);
 useEffect(()=>{callInfoRef.current=callInfo;},[callInfo]);
 const peerConnection=useRef<RTCPeerConnection|null>(null);
 const localMedia=useRef<MediaStream|null>(null);
 const localVideo=useRef<HTMLVideoElement|null>(null);
 const remoteVideo=useRef<HTMLVideoElement|null>(null);
 const remoteAudio=useRef<HTMLAudioElement|null>(null);
 const chatSocket=useRef<WebSocket|null>(null);
 function stopCallMedia(){peerConnection.current?.close();peerConnection.current=null;localMedia.current?.getTracks().forEach(track=>track.stop());localMedia.current=null;}
 async function prepareCallMedia(kind:'audio'|'video'){
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('This browser does not support microphone or camera access.');
  const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:kind==='video'});
  localMedia.current=stream;
  if(localVideo.current){localVideo.current.srcObject=stream;void localVideo.current.play().catch(()=>undefined);}
  return stream;
 }
 function makePeerConnection(callId:string,stream:MediaStream){
  const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
  peerConnection.current=pc;
  stream.getTracks().forEach(track=>pc.addTrack(track,stream));
  pc.onicecandidate=e=>{if(e.candidate&&chatSocket.current?.readyState===WebSocket.OPEN)chatSocket.current.send(JSON.stringify({type:'call:signal',callId,signal:{candidate:e.candidate.toJSON()}}));};
  pc.ontrack=e=>{const remote=e.streams[0];if(remoteVideo.current){remoteVideo.current.srcObject=remote;void remoteVideo.current.play().catch(()=>undefined);}if(remoteAudio.current){remoteAudio.current.srcObject=remote;void remoteAudio.current.play().catch(()=>undefined);}};
  pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')setCallInfo(old=>old?{...old,message:'Connection failed. A TURN relay may be required on this network.'}:old);};
  return pc;
 }
 async function startCall(kind:'audio'|'video'){
  if(!chat||!chatSocket.current||chatSocket.current.readyState!==WebSocket.OPEN||callBusy||accountType==='guest')return;
  setCallBusy(true);
  try{chatSocket.current.send(JSON.stringify({type:'call:start',peerId:chat.id,kind}));}
  catch(e){setChatError(e instanceof Error?e.message:'Could not start call');}
  finally{setCallBusy(false);}
 }
 async function acceptCall(){
  if(!callInfo||callInfo.status!=='incoming'||!chatSocket.current||chatSocket.current.readyState!==WebSocket.OPEN)return;
  setCallBusy(true);
  try{const stream=await prepareCallMedia(callInfo.kind);makePeerConnection(callInfo.id,stream);chatSocket.current.send(JSON.stringify({type:'call:accept',callId:callInfo.id}));setCallInfo(v=>v?{...v,status:'active',message:'Connecting…'}:v);}
  catch(e){setCallInfo(v=>v?{...v,message:e instanceof Error?e.message:'Could not access microphone or camera'}:v);}
  finally{setCallBusy(false);}
 }
 function finishCall(){
  if(callInfo&&chatSocket.current?.readyState===WebSocket.OPEN)chatSocket.current.send(JSON.stringify({type:callInfo.status==='incoming'?'call:reject':callInfo.status==='ringing'?'call:cancel':'call:end',callId:callInfo.id}));
  stopCallMedia();
 }

 const headers={ 'Content-Type':'application/json', ...(token?{Authorization:'Bearer '+token}:{}) };
 async function loadMe(t:string){try{const r=await fetch(API+'/auth/me',{headers:{Authorization:'Bearer '+t}});if(!r.ok)throw new Error('Session expired');const d=await r.json();setMe(d.user);setAccountType(d.accountType==='guest'?'guest':'user');setGuestPermissions(d.guest?.permissions||{});setGuestUpgradeEnabled(d.guest?.upgradeEnabled===true);setGuestExpiresAt(d.accountType==='guest'?d.sessionExpiresAt||null:null);if(d.accountType==='guest'){const p=d.guest?.permissions||{};setPage(p.discover?'Discover':p.randoms?'Randoms':p.chat?'Chat':p.liveViewing?'Live':'Me');}else if(!d.user.displayName)setPage('Me');}catch{localStorage.removeItem('discover_token');setToken('');setMe(null);setAccountType('user');setGuestPermissions({});setGuestExpiresAt(null);}}
 async function loadProfiles(searchTerm=''){if(!token||!guestCan('discover'))return;try{const suffix=searchTerm.trim()?'?q='+encodeURIComponent(searchTerm.trim()):'';const r=await fetch(API+'/discover/profiles'+suffix,{headers:{Authorization:'Bearer '+token}});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load profiles');setProfiles(d.profiles||[]);}catch(e){setError(e instanceof Error?e.message:'Could not load profiles. Check the API connection.');}}
 useEffect(()=>{if(token)loadMe(token);fetch(API+'/platform/config').then(async r=>{const d=await r.json();if(r.ok&&d.config)setPlatformConfig(v=>({...v,...d.config}));}).catch(()=>undefined);},[]);
 useEffect(()=>{if(token&&page==='Me'&&accountType!=='guest')loadSessions();},[token,page,accountType]);
 useEffect(()=>{if(!token||page!=='Me'||accountType==='guest')return;fetch(API+'/features/agents/me',{headers:{Authorization:'Bearer '+token}}).then(async r=>{const d=await r.json();if(r.ok)setAgentSummary(d.agent||null);}).catch(()=>undefined);},[token,page,accountType]);
 useEffect(()=>{if(!token||page!=='Me'||accountType==='guest')return;fetch(API+'/profile/privacy',{headers:{Authorization:'Bearer '+token}}).then(async r=>{const d=await r.json();if(r.ok&&d.privacy)setProfilePrivacy(d.privacy);}).catch(()=>undefined);},[token,page,accountType]);
 useEffect(()=>{if(!token||page!=='Me'||accountType==='guest')return;setProfileVisitsBusy(true);fetch(API+'/features/profile-visits',{headers:{Authorization:'Bearer '+token}}).then(async r=>{const d=await r.json();if(r.ok)setProfileVisits(Array.isArray(d.visits)?d.visits:[]);}).catch(()=>undefined).finally(()=>setProfileVisitsBusy(false));},[token,page,accountType]);
 useEffect(()=>{if(!token||page!=='Me'||accountType==='guest')return;setReceivedGiftsBusy(true);fetch(API+'/features/gifts/received',{headers:{Authorization:'Bearer '+token}}).then(async r=>{const d=await r.json();if(r.ok)setReceivedGifts(Array.isArray(d.gifts)?d.gifts:[]);}).catch(()=>undefined).finally(()=>setReceivedGiftsBusy(false));},[token,page,accountType]);
 useEffect(()=>{if(!token||page!=='Me'||accountType==='guest')return;fetch(API+'/features/notifications',{headers:{Authorization:'Bearer '+token}}).then(async r=>{const d=await r.json();if(r.ok){setNotificationItems(Array.isArray(d.notifications)?d.notifications:[]);setNotificationUnread(Number(d.unread||0));}}).catch(()=>undefined);},[token,page,accountType]);
 useEffect(()=>{
  if(!token||accountType==='guest')return;
  let active=true,busy=false;
  const refresh=async()=>{
   if(busy)return;busy=true;
   try{
    const r=await fetch(API+'/features/notifications',{headers:{Authorization:'Bearer '+token}});
    const d=await r.json();
    if(active&&r.ok){
     setNotificationUnread(Number(d.unread||0));
     if(page==='Me')setNotificationItems(Array.isArray(d.notifications)?d.notifications:[]);
    }
   }catch{}finally{busy=false;}
  };
  const timer=window.setInterval(()=>{void refresh();},15000);
  return()=>{active=false;window.clearInterval(timer);};
 },[token,accountType,page]);

 useEffect(()=>{if(!token||accountType==='guest')return;fetch(API+'/otp/status',{headers:{Authorization:'Bearer '+token}}).then(async r=>{const d=await r.json();if(r.ok){setOtpEmail(d.email||'');setOtpPhone(d.phone||'');setOtpEmailVerified(d.emailVerified===true);setOtpPhoneVerified(d.phoneVerified===true);setOtpRewardClaimed(d.firstRewardClaimed===true);}}).catch(()=>undefined);},[token,accountType]);
 useEffect(()=>{if(!token||accountType==='guest')return;fetch(API+'/verification/status',{headers:{Authorization:'Bearer '+token}}).then(async r=>{const d=await r.json();if(r.ok){setVerificationStatus(d.verification?.status||'unverified');setVerificationNote(d.verification?.reviewNote||'');}}).catch(()=>undefined);},[token,accountType]);
 useEffect(()=>{
  if(!me)return;
  setName(me.displayName||'');
  setCountry(countryCode(me.country));
  setLanguage(me.language||'English');
  setBio(me.bio||'');
  setGender(me.gender||'other');
  setAudioCallRate(Number(me.audioCallRate??10));setVideoCallRate(Number(me.videoCallRate??25));
 },[me]);
 useEffect(()=>{if(!token||page!=='Discover'||!platformConfig.discoverEnabled)return;fetch(API+'/features/ads?placement=discover',{headers:{Authorization:'Bearer '+token}}).then(async r=>{const d=await r.json();if(r.ok){const ads=Array.isArray(d.ads)?d.ads:[];setAdCampaigns(ads);ads.forEach((ad:AdCampaign)=>fetch(API+'/features/ads/'+ad.id+'/impression',{method:'POST',headers}).catch(()=>undefined));}}).catch(()=>undefined);},[token,page,platformConfig.discoverEnabled]);

 useEffect(()=>{if(!token||page!=='Live'||!platformConfig.liveEnabled||!guestCan('liveViewing'))return;let cancelled=false;const load=async()=>{try{const [roomsResponse,eventsResponse]=await Promise.all([fetch(API+'/features/live/rooms',{headers:{Authorization:'Bearer '+token}}),fetch(API+'/features/live/events',{headers:{Authorization:'Bearer '+token}})]);const roomsData=await roomsResponse.json(),eventsData=await eventsResponse.json();if(!roomsResponse.ok)throw new Error(roomsData.error||'Could not load live rooms');if(!cancelled){setLiveRooms(roomsData.rooms||[]);if(eventsResponse.ok)setLiveEvents(eventsData.events||[]);}if(guestCan('liveHosting')){const mine=await fetch(API+'/features/live/events/mine',{headers:{Authorization:'Bearer '+token}});const md=await mine.json();if(!cancelled&&mine.ok)setMyLiveEvents(md.events||[]);}}catch(e){if(!cancelled)setLiveNotice(e instanceof Error?e.message:'Could not load live data');}};void load();const timer=window.setInterval(load,15000);return()=>{cancelled=true;window.clearInterval(timer);};},[token,page,platformConfig.liveEnabled,accountType,guestPermissions]);
 useEffect(()=>{if(!liveRoom||!token)return;const timer=window.setInterval(()=>fetch(API+'/features/live/rooms/'+liveRoom.id+'/heartbeat',{method:'POST',headers}).catch(()=>undefined),20000);return()=>window.clearInterval(timer);},[liveRoom?.id,token]);
 useEffect(()=>{
  let cancelled=false;let room:any=null;
  const connect=async()=>{
   if(!liveRoom||!token)return;
   if(!liveRoom.mediaAvailable){setLiveMediaStatus('LiveKit is not configured on the server.');return;}
   try{
    setLiveMediaStatus('Connecting to live media…');
    const response=await fetch(API+'/features/live/rooms/'+liveRoom.id+'/token',{method:'POST',headers:{Authorization:'Bearer '+token}});
    const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not get LiveKit access');
    const sdk=(window as any).LivekitClient;if(!sdk?.Room)throw new Error('LiveKit browser SDK did not load. Refresh and try again.');
    room=new sdk.Room({adaptiveStream:true,dynacast:true});liveKitRoomRef.current=room;
    room.on(sdk.RoomEvent.TrackSubscribed,(track:any)=>{if(cancelled)return;const element=track.attach();if(liveRemoteContainerRef.current)liveRemoteContainerRef.current.appendChild(element);});
    room.on(sdk.RoomEvent.TrackUnsubscribed,(track:any)=>{track.detach().forEach((element:HTMLElement)=>element.remove());});
    room.on(sdk.RoomEvent.Reconnecting,()=>{if(!cancelled)setLiveMediaStatus('Network interrupted. LiveKit is trying to reconnect…');});
    room.on(sdk.RoomEvent.Reconnected,()=>{if(!cancelled)setLiveMediaStatus(data.role==='host'?'Reconnected. Checking camera and microphone…':'Reconnected to live stream.');});
    room.on(sdk.RoomEvent.Disconnected,()=>{if(!cancelled){setLiveMediaStatus('Media connection ended. Rejoin the live room to reconnect.');setLiveCameraEnabled(false);setLiveMicrophoneEnabled(false);}});
    await room.connect(data.url,data.token);
    if(data.role==='host'){
     await room.localParticipant.enableCameraAndMicrophone();
     setLiveCameraEnabled(true);setLiveMicrophoneEnabled(true);
     room.localParticipant.videoTrackPublications.forEach((publication:any)=>{if(publication.track&&liveLocalVideoRef.current)publication.track.attach(liveLocalVideoRef.current);});
     setLiveMediaStatus('You are live. Camera and microphone are publishing.');
    }else setLiveMediaStatus('Connected. Waiting for the host video/audio…');
   }catch(error){if(!cancelled)setLiveMediaStatus(error instanceof Error?error.message:'Could not connect to LiveKit.');}
  };
  void connect();
  return()=>{cancelled=true;if(room){room.disconnect();if(liveKitRoomRef.current===room)liveKitRoomRef.current=null;}setLiveCameraEnabled(false);setLiveMicrophoneEnabled(false);if(liveLocalVideoRef.current)liveLocalVideoRef.current.srcObject=null;if(liveRemoteContainerRef.current)liveRemoteContainerRef.current.replaceChildren();};
 },[liveRoom?.id,token]);

 async function loadLiveEvents(){
  try{
   const r=await fetch(API+'/features/live/events',{headers});const d=await r.json();if(r.ok)setLiveEvents(d.events||[]);
   if(guestCan('liveHosting')){const mine=await fetch(API+'/features/live/events/mine',{headers});const md=await mine.json();if(mine.ok)setMyLiveEvents(md.events||[]);}
  }catch{}
 }
 async function createLiveEvent(e:React.FormEvent){
  e.preventDefault();if(liveEventBusy)return;setLiveEventBusy(true);setLiveEventNotice('');
  try{const r=await fetch(API+'/features/live/events',{method:'POST',headers,body:JSON.stringify({title:liveEventTitle,category:liveEventCategory,description:liveEventDescription,scheduledAt:new Date(liveEventScheduledAt).toISOString()})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not schedule live event');setLiveEventTitle('');setLiveEventDescription('');setLiveEventNotice('Live event scheduled.');await loadLiveEvents();}
  catch(e){setLiveEventNotice(e instanceof Error?e.message:'Could not schedule live event');}finally{setLiveEventBusy(false);}
 }
 async function startLiveEvent(event:LiveEvent){
  setLiveEventBusy(true);setLiveEventNotice('');
  try{const r=await fetch(API+'/features/live/events/'+event.id+'/start',{method:'POST',headers,body:'{}'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not start event');setLiveRoom(d.room);setLiveEventNotice(d.notice||'Event started.');await Promise.all([loadLiveRooms(),loadLiveEvents()]);}
  catch(e){setLiveEventNotice(e instanceof Error?e.message:'Could not start event');}finally{setLiveEventBusy(false);}
 }
 async function cancelLiveEvent(event:LiveEvent){
  setLiveEventBusy(true);setLiveEventNotice('');
  try{const r=await fetch(API+'/features/live/events/'+event.id+'/cancel',{method:'POST',headers,body:'{}'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not cancel event');setLiveEventNotice('Scheduled event cancelled.');await loadLiveEvents();}
  catch(e){setLiveEventNotice(e instanceof Error?e.message:'Could not cancel event');}finally{setLiveEventBusy(false);}
 }
 async function createLiveRoom(e:React.FormEvent){e.preventDefault();if(!liveRoomTitle.trim()||liveBusy)return;setLiveBusy(true);setLiveNotice('');try{const r=await fetch(API+'/features/live/rooms',{method:'POST',headers,body:JSON.stringify({title:liveRoomTitle,category:liveRoomCategory})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not create live room');setLiveRoom(d.room);setLiveRoomTitle('');setLiveNotice(d.notice||'Live room created.');await loadLiveRooms();}catch(e){setLiveNotice(e instanceof Error?e.message:'Could not create live room');}finally{setLiveBusy(false);}}
 async function loadLiveRooms(){try{const r=await fetch(API+'/features/live/rooms',{headers});const d=await r.json();if(r.ok)setLiveRooms(d.rooms||[]);}catch{}}
 async function toggleLiveCamera(){const participant=liveKitRoomRef.current?.localParticipant;if(!participant)return;try{const next=!liveCameraEnabled;await participant.setCameraEnabled(next);setLiveCameraEnabled(next);}catch(e){setLiveNotice(e instanceof Error?e.message:'Could not change camera state');}}
 async function toggleLiveMicrophone(){const participant=liveKitRoomRef.current?.localParticipant;if(!participant)return;try{const next=!liveMicrophoneEnabled;await participant.setMicrophoneEnabled(next);setLiveMicrophoneEnabled(next);}catch(e){setLiveNotice(e instanceof Error?e.message:'Could not change microphone state');}}
 async function joinLiveRoom(room:LiveRoom){setLiveBusy(true);setLiveNotice('');try{const r=await fetch(API+'/features/live/rooms/'+room.id+'/join',{method:'POST',headers,body:'{}'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not join live room');setLiveRoom({...room,...d.room});setLiveNotice(d.notice||'Joined room.');}catch(e){setLiveNotice(e instanceof Error?e.message:'Could not join live room');}finally{setLiveBusy(false);}}
 async function leaveLiveRoom(){if(!liveRoom)return;setLiveBusy(true);try{await fetch(API+'/features/live/rooms/'+liveRoom.id+'/leave',{method:'POST',headers,body:'{}'});setLiveRoom(null);await loadLiveRooms();}finally{setLiveBusy(false);}}
 async function endLiveRoom(){if(!liveRoom)return;setLiveBusy(true);try{const r=await fetch(API+'/features/live/rooms/'+liveRoom.id+'/end',{method:'POST',headers,body:'{}'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not end room');setLiveRoom(null);setLiveNotice('Live room ended.');await loadLiveRooms();}catch(e){setLiveNotice(e instanceof Error?e.message:'Could not end room');}finally{setLiveBusy(false);}}
 async function reportLiveRoom(room:LiveRoom){const reason=window.prompt('Why are you reporting this live room?');if(!reason?.trim())return;setLiveBusy(true);try{const r=await fetch(API+'/features/live/rooms/'+room.id+'/report',{method:'POST',headers,body:JSON.stringify({reason})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not report room');setLiveNotice('Report submitted to the moderation team.');}catch(e){setLiveNotice(e instanceof Error?e.message:'Could not report room');}finally{setLiveBusy(false);}}
 useEffect(()=>{if(token&&page==='Explore')loadCatalog();},[token,page,catalogCategory]);
 useEffect(()=>{if(!token||page!=='Discover'||!guestCan('discover'))return;const timer=window.setTimeout(()=>loadProfiles(guestCan('search')?query:''),450);return()=>window.clearTimeout(timer);},[page,token,accountType,guestPermissions,query]);
 async function loadDailyReward(){if(!token||accountType==='guest')return;try{const r=await fetch(API+'/rewards/daily/status',{headers:{Authorization:'Bearer '+token}});const d=await r.json();if(r.ok)setDailyReward({claimedToday:!!d.claimedToday,todayReward:Number(d.todayReward??10),streak:Number(d.streak||0),lastClaimDay:d.lastClaimDay||null});}catch{}}
 async function claimDailyReward(){if(!token||dailyRewardBusy||dailyReward.claimedToday)return;setDailyRewardBusy(true);setDailyRewardNotice('');try{const r=await fetch(API+'/rewards/daily/claim',{method:'POST',headers,body:JSON.stringify({})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not claim daily reward');setDailyReward(v=>({...v,claimedToday:true,todayReward:Number(d.rewardCoins??v.todayReward),streak:Number(d.streak||v.streak)}));setWalletBalance(Number(d.balance||walletBalance));setDailyRewardNotice(d.alreadyClaimed?'Today’s reward was already claimed.':'You received '+Number(d.rewardCoins||0)+' coins!');await loadWallet();}catch(e){setDailyRewardNotice(e instanceof Error?e.message:'Could not claim daily reward');}finally{setDailyRewardBusy(false);}}
 async function applyForAgent(e:React.FormEvent){e.preventDefault();setAgentBusy(true);setAgentNotice('');try{const r=await fetch(API+'/features/agents/apply',{method:'POST',headers,body:JSON.stringify({message:agentApplyMessage})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not submit Agent application');setAgentSummary(d.agent||null);setAgentNotice('Your Agent application has been submitted for Admin review.');}catch(e){setAgentNotice(e instanceof Error?e.message:'Could not submit Agent application');}finally{setAgentBusy(false);}}
 async function loadSupportTickets(){if(!token)return;setSupportLoading(true);setSupportError('');try{const r=await fetch(API+'/features/support/tickets',{headers:{Authorization:'Bearer '+token}});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load support tickets');setSupportTickets(d.tickets||[]);}catch(e){setSupportError(e instanceof Error?e.message:'Could not load support tickets');}finally{setSupportLoading(false);}}
 async function openSupportTicket(ticket:SupportTicket){setSupportActive(ticket);setSupportError('');try{const r=await fetch(API+'/features/support/tickets/'+ticket.id+'/messages',{headers:{Authorization:'Bearer '+token}});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load conversation');setSupportMessages(d.messages||[]);setSupportActive(v=>v?{...v,...d.ticket}:v);}catch(e){setSupportError(e instanceof Error?e.message:'Could not load conversation');}}
 async function createSupportTicket(e:React.FormEvent){e.preventDefault();if(!supportSubject.trim()||!supportDraft.trim())return;setSupportBusy(true);setSupportError('');try{const r=await fetch(API+'/features/support/tickets',{method:'POST',headers,body:JSON.stringify({subject:supportSubject,category:supportCategory,message:supportDraft})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not create ticket');setSupportSubject('');setSupportDraft('');await loadSupportTickets();if(d.ticket)await openSupportTicket(d.ticket);}catch(e){setSupportError(e instanceof Error?e.message:'Could not create support ticket');}finally{setSupportBusy(false);}}
 async function sendSupportMessage(e:React.FormEvent){e.preventDefault();if(!supportActive||!supportDraft.trim())return;setSupportBusy(true);setSupportError('');try{const r=await fetch(API+'/features/support/tickets/'+supportActive.id+'/messages',{method:'POST',headers,body:JSON.stringify({text:supportDraft})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not send message');setSupportDraft('');await openSupportTicket(supportActive);await loadSupportTickets();}catch(e){setSupportError(e instanceof Error?e.message:'Could not send support message');}finally{setSupportBusy(false);}}
 useEffect(()=>{if(token&&page==='Support')loadSupportTickets();},[token,page]);
 async function loadSessions(){if(!token||accountType==='guest')return;setSessionsBusy(true);try{const r=await fetch(API+'/sessions',{headers:{Authorization:'Bearer '+token}});const d=await r.json();if(r.ok)setUserSessions(d.sessions||[]);}catch{setSessionsNotice('Could not load sessions.');}finally{setSessionsBusy(false);}}
 async function revokeSession(id:string){setSessionsBusy(true);setSessionsNotice('');try{const r=await fetch(API+'/sessions/'+id,{method:'DELETE',headers});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not revoke session');await loadSessions();setSessionsNotice('Session revoked.');}catch(e){setSessionsNotice(e instanceof Error?e.message:'Could not revoke session');}finally{setSessionsBusy(false);}}
 async function revokeOtherSessions(){setSessionsBusy(true);setSessionsNotice('');try{const r=await fetch(API+'/sessions/revoke-others',{method:'POST',headers,body:JSON.stringify({})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not revoke sessions');await loadSessions();setSessionsNotice('Revoked '+Number(d.revoked||0)+' other sessions.');}catch(e){setSessionsNotice(e instanceof Error?e.message:'Could not revoke sessions');}finally{setSessionsBusy(false);}}
 async function loadRecharges(){if(!token||accountType==='guest')return;try{const [settings,requests,cryptoOrders]=await Promise.all([fetch(API+'/payments/settings',{headers:{Authorization:'Bearer '+token}}),fetch(API+'/payments/recharges',{headers:{Authorization:'Bearer '+token}}),fetch(API+'/payments/binance/orders',{headers:{Authorization:'Bearer '+token}})]);const s=await settings.json(),r=await requests.json(),c=await cryptoOrders.json();if(settings.ok)setPaymentSettings(s.settings);if(requests.ok)setRechargeRequests(r.requests||[]);if(cryptoOrders.ok)setBinanceOrders(c.orders||[]);}catch{}}
 async function submitRecharge(e:React.FormEvent){e.preventDefault();if(!paymentSettings?.manualBdtEnabled||rechargeBusy)return;setRechargeBusy(true);setRechargeNotice('');try{const r=await fetch(API+'/payments/recharges',{method:'POST',headers,body:JSON.stringify({amountBdt:Number(rechargeAmount),method:rechargeMethod,senderAccount:rechargeSender,transactionReference:rechargeReference,idempotencyKey:crypto.randomUUID()})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not submit recharge');setRechargeNotice('Recharge request submitted for Admin verification. Coins will be credited only after approval.');setRechargeAmount('');setRechargeSender('');setRechargeReference('');await loadRecharges();}catch(e){setRechargeNotice(e instanceof Error?e.message:'Could not submit recharge');}finally{setRechargeBusy(false);}}
 async function createBinancePayOrder(e:React.FormEvent){
  e.preventDefault();if(!paymentSettings?.binancePayEnabled||binanceBusy)return;setBinanceBusy(true);setBinanceNotice('');
  try{const r=await fetch(API+'/payments/binance/orders',{method:'POST',headers,body:JSON.stringify({amountUsdt:Number(binanceAmount),idempotencyKey:crypto.randomUUID()})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not create Binance Pay order');const order=d.order as BinancePayOrder;setBinanceOrders(old=>[order,...old.filter(x=>x.id!==order.id)]);setBinanceAmount('');setBinanceNotice('Payment order created. Complete payment through Binance, then refresh its status.');}
  catch(e){setBinanceNotice(e instanceof Error?e.message:'Could not create Binance Pay order');}finally{setBinanceBusy(false);}
 }
 async function refreshBinancePayOrder(order:BinancePayOrder){
  setBinanceBusy(true);setBinanceNotice('');
  try{const r=await fetch(API+'/payments/binance/orders/'+order.id+'/refresh',{method:'POST',headers,body:'{}'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not verify Binance Pay order');setBinanceOrders(old=>old.map(x=>x.id===d.order.id?d.order:x));if(d.order.status==='paid'){setBinanceNotice('Payment verified. Coins have been credited to your wallet.');await loadWallet();}else setBinanceNotice('Payment status: '+d.order.status+'.');}
  catch(e){setBinanceNotice(e instanceof Error?e.message:'Could not verify Binance Pay order');}finally{setBinanceBusy(false);}
 }
 async function loadWithdrawals(){if(!token||accountType==='guest')return;try{const [eligibility,requests]=await Promise.all([fetch(API+'/withdrawals/eligibility',{headers:{Authorization:'Bearer '+token}}),fetch(API+'/withdrawals',{headers:{Authorization:'Bearer '+token}})]);const e=await eligibility.json(),r=await requests.json();if(eligibility.ok)setWithdrawalEligibility(e);if(requests.ok)setWithdrawalRequests(Array.isArray(r.withdrawals)?r.withdrawals:[]);}catch{}}
 async function submitWithdrawal(e:React.FormEvent){e.preventDefault();if(!withdrawalEligibility?.eligible||withdrawalBusy)return;setWithdrawalBusy(true);setWithdrawalNotice('');try{const r=await fetch(API+'/withdrawals',{method:'POST',headers,body:JSON.stringify({amount:Number(withdrawalAmount),payoutMethod:withdrawalMethod,payoutAccount:withdrawalAccount,idempotencyKey:crypto.randomUUID()})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not submit withdrawal');setWithdrawalNotice('Withdrawal request submitted. Coins are reserved pending Admin review.');setWithdrawalAmount('');setWithdrawalAccount('');await Promise.all([loadWallet(),loadWithdrawals()]);}catch(e){setWithdrawalNotice(e instanceof Error?e.message:'Could not submit withdrawal');}finally{setWithdrawalBusy(false);}}
 async function loadWallet(){
  if(!token)return;
  setWalletLoading(true);setWalletError('');
  try{
   const r=await fetch(API+(accountType==='guest'?'/features/wallet':'/wallet'),{headers:{Authorization:'Bearer '+token}});
   const d=await r.json();
   if(!r.ok)throw new Error(d.error||'Could not load wallet');
   setWalletBalance(Number(d.balance||0));setWalletDiamondBalance(Number(d.diamondBalance||0));setWalletTransactions(Array.isArray(d.transactions)?d.transactions:[]);setDiamondTransactions(Array.isArray(d.diamondTransactions)?d.diamondTransactions:[]);
  }catch(e){setWalletError(e instanceof Error?e.message:'Could not load wallet');}
  finally{setWalletLoading(false);}
 }
 useEffect(()=>{if(token&&page==='Wallet'&&guestCan('coins'))loadWallet();if(token&&page==='Wallet'&&platformConfig.walletEnabled&&accountType!=='guest'){loadDailyReward();loadWithdrawals();loadRecharges();}},[token,page,accountType,guestPermissions]);
 useEffect(()=>{if(!token||!selected)return;setFeatureMessage('');setGiftQuantity(1);(async()=>{try{const [status,gifts]=await Promise.all([fetch(API+'/features/follows/'+selected.id+'/status',{headers:{Authorization:'Bearer '+token}}),fetch(API+'/features/gifts',{headers:{Authorization:'Bearer '+token}})]);if(status.ok){const d=await status.json();setIsFollowing(!!d.following);setFollowerCount(Number(d.followers||0));setFollowingCount(Number(d.followingCount||0));}if(gifts.ok){const d=await gifts.json();setGiftCatalog(Array.isArray(d.gifts)?d.gifts:[]);}}catch{setFeatureMessage('Could not load follow and gift details.');}})();},[token,selected?.id,accountType,guestPermissions]);

 useEffect(()=>{
  if(!avatarFile){setAvatarPreview('');return;}
  const url=URL.createObjectURL(avatarFile);
  setAvatarPreview(url);
  return ()=>URL.revokeObjectURL(url);
 },[avatarFile]);
 useEffect(()=>{activeGroupIdRef.current=activeGroup?.id||'';},[activeGroup]);
 useEffect(()=>{
  if(!token||(accountType==='guest'&&guestPermissions.chat!==true))return;
  const scheme=location.protocol==='https:'?'wss':'ws';
  const ws=new WebSocket(`${scheme}://${location.host}/api/chat`);
  chatSocket.current=ws;

  ws.onopen=()=>ws.send(JSON.stringify({type:'auth',token}));

  ws.onmessage=event=>{
   try{
    const data=JSON.parse(event.data);

    if(data.type==='ready'){
     setChatConnected(true);
     setChatError('');
    }else if(data.type==='history'){
     setChatMessages(Array.isArray(data.messages)?data.messages:[]);
    }else if(data.type==='message'&&data.message){
     setChatMessages(old=>old.some(m=>m.id===data.message.id)
      ?old.map(m=>m.id===data.message.id?data.message:m)
      :[...old,data.message].sort((a,b)=>a.sentAt-b.sentAt));
    }else if(data.type==='conversation'){
     setChatMessages(old=>{
      const others=old.filter(m=>
       m.from!==data.peerId&&m.to!==data.peerId
      );
      return [...others,...(Array.isArray(data.messages)?data.messages:[])]
       .sort((a,b)=>a.sentAt-b.sentAt);
     });
    }else if(data.type==='group:history'){
     if(data.groupId===activeGroupIdRef.current)setGroupMessages(Array.isArray(data.messages)?data.messages:[]);
    }else if(data.type==='group:message'&&data.message){
     if(data.message.groupId===activeGroupIdRef.current)setGroupMessages(old=>old.some(m=>m.id===data.message.id)?old:[...old,data.message].sort((x,y)=>new Date(x.createdAt).getTime()-new Date(y.createdAt).getTime()));
     setChatGroups(old=>old.map(g=>g.id===data.message.groupId?{...g,lastMessage:{text:data.message.text,senderId:data.message.senderId,createdAt:data.message.createdAt},lastMessageAt:data.message.createdAt}:g).sort((x,y)=>new Date(y.lastMessageAt).getTime()-new Date(x.lastMessageAt).getTime()));
    }else if(data.type==='group:updated'&&data.group){
     setChatGroups(old=>[data.group,...old.filter(g=>g.id!==data.group.id)]);
     if(activeGroupIdRef.current===data.group.id)setActiveGroup(data.group);
    }else if(data.type==='seen'){
     setChatMessages(old=>old.map(m=>
      m.id===data.messageId?{...m,seenAt:data.seenAt}:m
     ));
    }else if(data.type==='call:incoming'){
     setCallInfo({id:data.callId,peerId:data.callerId,kind:data.kind,rate:Number(data.ratePerMinute||0),status:'incoming'});
     setPage('Chat');
     void fetch(API+'/profiles/'+data.callerId,{headers}).then(async response=>{const profileData=await response.json();if(response.ok&&profileData.profile){setPeerProfiles(old=>({...old,[data.callerId]:profileData.profile}));setChat(profileData.profile);}}).catch(()=>undefined);
    }else if(data.type==='call:ringing'){
     setCallInfo({id:data.callId,peerId:data.peerId,kind:data.kind,rate:Number(data.ratePerMinute||0),status:'ringing'});
    }else if(data.type==='call:accepted'){
     setCallInfo(old=>old?{...old,status:'active',message:'Connecting…'}:old);
     const currentCall=callInfoRef.current;
     if(currentCall&&currentCall.id===data.callId&&currentCall.status==='ringing'){
      void (async()=>{try{const stream=await prepareCallMedia(currentCall!.kind);const pc=makePeerConnection(data.callId,stream);const offer=await pc.createOffer();await pc.setLocalDescription(offer);chatSocket.current?.send(JSON.stringify({type:'call:signal',callId:data.callId,signal:{description:pc.localDescription}}));}catch(e){setCallInfo(old=>old?{...old,message:e instanceof Error?e.message:'Could not start media'}:old);}})();
     }else if(currentCall&&currentCall.id===data.callId&&currentCall.status==='active'&&localMedia.current&&!peerConnection.current){
      makePeerConnection(data.callId,localMedia.current);
     }
    }else if(data.type==='call:signal'){
     void (async()=>{try{const signal=data.signal||{};let pc=peerConnection.current;if(!pc&&localMedia.current)pc=makePeerConnection(data.callId,localMedia.current);if(!pc)return;if(signal.description){await pc.setRemoteDescription(new RTCSessionDescription(signal.description));if(signal.description.type==='offer'){const answer=await pc.createAnswer();await pc.setLocalDescription(answer);chatSocket.current?.send(JSON.stringify({type:'call:signal',callId:data.callId,signal:{description:pc.localDescription}}));}}else if(signal.candidate){await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));}}catch(e){setCallInfo(old=>old?{...old,message:e instanceof Error?e.message:'WebRTC negotiation failed'}:old);}})();
    }else if(data.type==='call:finished'){
     setCallInfo(old=>old?{...old,status:'finished',chargedCoins:Number(data.chargedCoins||0),billedMinutes:Number(data.billedMinutes||0),message:data.error||data.status}:old);
     stopCallMedia();
    }else if(data.type==='call:error'){
     setCallInfo(old=>old?{...old,message:data.error}:old);
     setChatError(data.error||'Call error');
    }else if(data.type==='error'){
     setChatError(data.error||'Chat connection error');
    }
   }catch{
    setChatError('Could not read a chat update.');
   }
  };

  ws.onclose=()=>{
   setChatConnected(false);
   if(chatSocket.current===ws)chatSocket.current=null;
  };
  ws.onerror=()=>setChatError('Chat connection failed. Please refresh and try again.');

  return()=>{
   ws.close();
   if(chatSocket.current===ws)chatSocket.current=null;
   setChatConnected(false);
  };
 },[token,accountType,guestPermissions]);

 useEffect(()=>{
  if(token&&page==='Chat'&&accountType!=='guest')void loadChatGroups();
 },[token,page,accountType]);
 useEffect(()=>{
  if(page==='Chat'&&activeGroup&&chatConnected&&chatSocket.current?.readyState===WebSocket.OPEN){
   chatSocket.current.send(JSON.stringify({type:'group:open',groupId:activeGroup.id}));
  }
 },[page,activeGroup,chatConnected]);
 useEffect(()=>{
  if(page==='Chat'&&chat&&chatConnected&&chatSocket.current?.readyState===WebSocket.OPEN){
   chatSocket.current.send(JSON.stringify({type:'open',peerId:chat.id}));
  }
 },[page,chat,chatConnected]);

 useEffect(()=>{
  const ids=Array.from(new Set(
   chatMessages.map(m=>m.from===me?.id?m.to:m.from)
  )).filter(id=>id&&id!==me?.id&&!peerProfiles[id]);

  ids.forEach(async id=>{
   try{
    const r=await fetch(API+'/profiles/'+id,{headers});
    if(r.ok){
     const d=await r.json();
     if(d.profile)setPeerProfiles(old=>({...old,[id]:d.profile}));
    }
   }catch{}
  });
 },[chatMessages,me?.id,token]);

 useEffect(()=>{
  const timer=window.setInterval(()=>setClock(Date.now()),30000);
  return()=>window.clearInterval(timer);
 },[]);
 useEffect(()=>{
  if(accountType!=='guest'||!guestExpiresAt)return;
  const remaining=new Date(guestExpiresAt).getTime()-Date.now();
  const timer=window.setTimeout(()=>{signOut();setError('Your Guest session has expired. Continue again to start a new session.');},Math.max(0,remaining));
  return()=>window.clearTimeout(timer);
 },[accountType,guestExpiresAt]);

 async function loadRandomMatches(){
  if(randomMatchesBusy)return;setRandomMatchesBusy(true);setError('');
  try{const params=new URLSearchParams();if(randomGender)params.set('gender',randomGender);if(randomCountry)params.set('country',randomCountry);if(randomLanguage.trim())params.set('language',randomLanguage.trim());if(randomSeen.length)params.set('exclude',randomSeen.slice(-50).join(','));params.set('limit','12');const r=await fetch(API+'/randoms/matches?'+params.toString(),{headers:{Authorization:'Bearer '+token}});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load matches');setRandomMatches(d.matches||[]);}
  catch(e){setError(e instanceof Error?e.message:'Could not load matches');}finally{setRandomMatchesBusy(false);}
 }
 async function findRandomProfile(){
  if(randomBusy)return;
  setRandomBusy(true);setError('');
  try{
   const params=new URLSearchParams();
   if(randomGender)params.set('gender',randomGender);
   if(randomCountry)params.set('country',randomCountry);
   if(randomLanguage.trim())params.set('language',randomLanguage.trim());
   if(randomSeen.length)params.set('exclude',randomSeen.slice(-50).join(','));
   const r=await fetch(API+'/randoms/profile?'+params.toString(),{headers:{Authorization:'Bearer '+token}});
   const d=await r.json();
   if(!r.ok)throw new Error(d.error||'No matching profile found');
   setRandomSeen(old=>[...old,d.profile.id].slice(-50));
   setSelected(d.profile);setPage('Discover');
  }catch(e){setError(e instanceof Error?e.message:'Random discovery failed');}
  finally{setRandomBusy(false);}
 }
 async function loadCatalog(){if(!token)return;setCatalogBusy(true);setCatalogMessage('');try{setCatalogSavedOnly(false);const params=new URLSearchParams({category:catalogCategory});if(catalogQuery.trim())params.set('q',catalogQuery.trim());const r=await fetch(API+'/features/catalog?'+params.toString(),{headers});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load listings');setCatalogListings(d.listings||[]);}catch(e){setCatalogMessage(e instanceof Error?e.message:'Could not load listings');}finally{setCatalogBusy(false);}}
 async function loadCatalogBookmarks(){if(!token)return;try{const r=await fetch(API+'/features/catalog/bookmarks',{headers});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load bookmarks');setCatalogListings(d.listings||[]);setCatalogSavedOnly(true);}catch(e){setCatalogMessage(e instanceof Error?e.message:'Could not load bookmarks');}}
 async function toggleCatalogBookmark(item:CatalogListing){try{const r=await fetch(API+'/features/catalog/'+item.id+'/bookmark',{method:item.bookmarked?'DELETE':'PUT',headers});const d=await r.json();if(!r.ok)throw new Error(d.error||'Bookmark update failed');setCatalogListings(old=>old.map(x=>x.id===item.id?{...x,bookmarked:!item.bookmarked}:x));}catch(e){setCatalogMessage(e instanceof Error?e.message:'Bookmark update failed');}}
 async function submitCatalogReview(){if(!catalogReview)return;try{const r=await fetch(API+'/features/catalog/'+catalogReview.id+'/review',{method:'PUT',headers,body:JSON.stringify({rating:catalogReview.rating,comment:catalogReview.comment})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Review failed');setCatalogMessage('Your review was saved.');setCatalogReview(null);await loadCatalog();}catch(e){setCatalogMessage(e instanceof Error?e.message:'Review failed');}}
 async function loadFollowList(type:'followers'|'following'){setFollowListType(type);setFollowListBusy(true);try{const r=await fetch(API+'/features/follows?type='+type,{headers:{Authorization:'Bearer '+token}});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load list');setFollowListUsers(Array.isArray(d.users)?d.users:[]);}catch(e){setFeatureMessage(e instanceof Error?e.message:'Could not load list');}finally{setFollowListBusy(false);}}
 async function markNotificationsRead(){const ids=notificationItems.filter(n=>!n.read).map(n=>n.id);if(!ids.length)return;try{const r=await fetch(API+'/features/notifications/read',{method:'PATCH',headers,body:JSON.stringify({ids})});if(r.ok){setNotificationItems(old=>old.map(n=>({...n,read:true})));setNotificationUnread(0);}}catch{}}
 async function toggleFollow(){if(!selected||featureBusy)return;setFeatureBusy(true);setFeatureMessage('');try{const r=await fetch(API+'/features/follows/'+selected.id,{method:isFollowing?'DELETE':'POST',headers});const d=await r.json();if(!r.ok)throw new Error(d.error||'Follow update failed');setIsFollowing(!isFollowing);if(typeof d.followers==='number')setFollowerCount(d.followers);}catch(e){setFeatureMessage(e instanceof Error?e.message:'Follow update failed');}finally{setFeatureBusy(false);}}
 async function toggleBlock(){if(!selected||featureBusy)return;if(!isBlocked&&!window.confirm("Block this user?"))return;setFeatureBusy(true);try{const r=await fetch(API+"/features/blocks/"+selected.id,{method:isBlocked?"DELETE":"POST",headers});const d=await r.json();if(!r.ok)throw new Error(d.error||"Block update failed");setIsBlocked(!isBlocked);setFeatureMessage(isBlocked?"User unblocked.":"User blocked.");}catch(e){setFeatureMessage(e instanceof Error?e.message:"Block update failed");}finally{setFeatureBusy(false);}}
 async function reportSelected(){if(!selected||featureBusy)return;const details=window.prompt("Describe the issue (optional):","");if(details===null)return;const reason=window.prompt("Reason: spam, harassment, hate, nudity, impersonation, scam, underage, or other","other")||"other";setFeatureBusy(true);try{const r=await fetch(API+"/features/reports",{method:"POST",headers,body:JSON.stringify({userId:selected.id,reason,details})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Report failed");setFeatureMessage("Report submitted for Admin review.");}catch(e){setFeatureMessage(e instanceof Error?e.message:"Report failed");}finally{setFeatureBusy(false);}}
 async function sendGift(giftId:string){if(!selected||featureBusy)return;setFeatureBusy(true);setFeatureMessage('');try{const r=await fetch(API+'/features/gifts/send',{method:'POST',headers,body:JSON.stringify({recipientId:selected.id,giftId,quantity:giftQuantity,idempotencyKey:crypto.randomUUID()})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not send gift');setFeatureMessage('Gift sent successfully.');if(guestCan('coins'))await loadWallet();}catch(e){setFeatureMessage(e instanceof Error?e.message:'Could not send gift');}finally{setFeatureBusy(false);}}
 async function loadChatGroups(){
  if(!token||accountType==='guest')return;
  try{const r=await fetch(API+'/chat/groups',{headers:{Authorization:'Bearer '+token}});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load groups');setChatGroups(d.groups||[]);}
  catch(e){setGroupNotice(e instanceof Error?e.message:'Could not load groups');}
 }
 async function createChatGroup(e:React.FormEvent){
  e.preventDefault();if(groupBusy)return;setGroupBusy(true);setGroupNotice('');
  try{const memberIds=groupMemberIds.split(/[\s,;]+/).map(v=>v.trim()).filter(Boolean);const r=await fetch(API+'/chat/groups',{method:'POST',headers,body:JSON.stringify({name:groupName,memberIds})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not create group');setChatGroups(old=>[d.group,...old.filter(g=>g.id!==d.group.id)]);setGroupName('');setGroupMemberIds('');setGroupNotice('Group created.');}
  catch(e){setGroupNotice(e instanceof Error?e.message:'Could not create group');}finally{setGroupBusy(false);}
 }
 async function addGroupMembers(e:React.FormEvent){
  e.preventDefault();if(!activeGroup||groupBusy)return;setGroupBusy(true);setGroupNotice('');
  try{const memberIds=groupInviteIds.split(/[\s,;]+/).map(v=>v.trim()).filter(Boolean);const r=await fetch(API+'/chat/groups/'+activeGroup.id+'/members',{method:'POST',headers,body:JSON.stringify({memberIds})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not add members');setActiveGroup(d.group);setChatGroups(old=>old.map(g=>g.id===d.group.id?d.group:g));setGroupInviteIds('');setGroupNotice('Members added.');}
  catch(e){setGroupNotice(e instanceof Error?e.message:'Could not add members');}finally{setGroupBusy(false);}
 }
 function openGroup(group:ChatGroup){
  setActiveGroup(group);setGroupMessages([]);setChat(null);setChatError('');setPage('Chat');
  if(chatSocket.current?.readyState===WebSocket.OPEN)chatSocket.current.send(JSON.stringify({type:'group:open',groupId:group.id}));
 }
 function sendGroupMessage(e:React.FormEvent){
  e.preventDefault();const text=groupDraft.trim();if(!text||!activeGroup||chatSocket.current?.readyState!==WebSocket.OPEN)return;
  chatSocket.current.send(JSON.stringify({type:'group:send',groupId:activeGroup.id,text}));setGroupDraft('');
 }
 function sendChat(e:React.FormEvent){
  e.preventDefault();
  const text=chatDraft.trim();
  if(!text||!chat||!chatSocket.current||chatSocket.current.readyState!==WebSocket.OPEN)return;
  chatSocket.current.send(JSON.stringify({type:'send',to:chat.id,text}));
  setChatDraft('');
  setChatError('');
 }

 function openChat(profile:Profile){
  setPeerProfiles(old=>({...old,[profile.id]:profile}));
  setChat(profile);
  setChatDraft('');
  setChatError('');
  setPage('Chat');
  setSelected(null);
 }

 const chatPeerIds=Array.from(new Set(
  chatMessages.map(m=>m.from===me?.id?m.to:m.from)
 )).filter(id=>id&&id!==me?.id);

 const chatPeers=chatPeerIds.map(id=>({
  profile:peerProfiles[id]||profiles.find(p=>p.id===id),
  last:chatMessages.filter(m=>m.from===id||m.to===id)
   .sort((a,b)=>b.sentAt-a.sentAt)[0]
 })).filter(x=>x.profile&&x.last)
   .sort((a,b)=>b.last!.sentAt-a.last!.sentAt);

 function guestCan(permission:GuestPermission){return accountType!=='guest'||guestPermissions[permission]===true;}
 async function createGuest(){setGuestActionBusy(true);setError('');try{const r=await fetch(API+'/auth/guest',{method:'POST',headers:{'Content-Type':'application/json'}});const d=await r.json();if(!r.ok)throw new Error(d.error||'Guest access unavailable');localStorage.setItem('discover_token',d.token);setToken(d.token);setMe(d.user);setAccountType('guest');setGuestPermissions(d.guest?.permissions||{});setGuestUpgradeEnabled(d.guest?.upgradeEnabled===true);setGuestExpiresAt(d.guest?.expiresAt||null);setAuthScreen('welcome');const p=d.guest?.permissions||{};setPage(p.discover?'Discover':p.randoms?'Randoms':p.chat?'Chat':p.liveViewing?'Live':'Me');}catch(e){setError(e instanceof Error?e.message:'Could not continue as Guest');}finally{setGuestActionBusy(false);}}
 async function upgradeGuest(e:React.FormEvent){e.preventDefault();setGuestActionBusy(true);setError('');try{const r=await fetch(API+'/auth/guest/upgrade',{method:'POST',headers,body:JSON.stringify({email:upgradeEmail,phone:upgradePhone,password:upgradePassword})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not upgrade account');localStorage.setItem('discover_token',d.token);setToken(d.token);setMe(d.user);setAccountType('user');setGuestPermissions({});setGuestExpiresAt(null);setGuestUpgradeEnabled(false);setUpgradePassword('');setPage(d.user.displayName?'Discover':'Me');}catch(e){setError(e instanceof Error?e.message:'Could not upgrade Guest account');}finally{setGuestActionBusy(false);}}
 async function submitAuth(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{const r=await fetch(API+'/auth/'+(mode==='register'?'register':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(mode==='register'?{name,email,phone,password,birthday,referralCode}:{identity,password})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Request failed');localStorage.setItem('discover_token',d.token);setToken(d.token);setMe(d.user);if(mode==='register')setPage('Me');else if(d.user.displayName)setPage('Discover');else setPage('Me');}catch(e){setError(e instanceof Error?e.message:'Something went wrong');}finally{setBusy(false);}}
 async function saveCallRates(e:React.FormEvent){e.preventDefault();setCallRateBusy(true);setCallRateNotice('');try{const r=await fetch(API+'/profile/call-rates',{method:'PATCH',headers,body:JSON.stringify({audioCallRate,videoCallRate})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not save call rates');setCallRateNotice('Call rates saved.');setMe(v=>v?{...v,audioCallRate:d.audioCallRate,videoCallRate:d.videoCallRate}:v);}catch(e){setCallRateNotice(e instanceof Error?e.message:'Could not save call rates');}finally{setCallRateBusy(false);}}
 async function savePrivacy(next:ProfilePrivacy){setPrivacyBusy(true);setPrivacyNotice('');try{const r=await fetch(API+'/profile/privacy',{method:'PATCH',headers,body:JSON.stringify(next)});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not save privacy settings');setProfilePrivacy(d.privacy);setPrivacyNotice('Privacy settings saved.');}catch(e){setPrivacyNotice(e instanceof Error?e.message:'Could not save privacy settings');}finally{setPrivacyBusy(false);}}
 async function saveProfile(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{
  let avatarUrl=me?.avatarUrl||'';
  if(avatarFile){
   const form=new FormData();form.append('avatar',avatarFile);
   const uploadResponse=await fetch(API+'/profile/avatar',{method:'POST',headers:token?{Authorization:'Bearer '+token}:{},body:form});
   const uploadData=await uploadResponse.json();
   if(!uploadResponse.ok)throw new Error(uploadData.error||'Could not upload profile photo');
   avatarUrl=uploadData.avatarUrl;
  }
  const r=await fetch(API+'/profile',{method:'PATCH',headers,body:JSON.stringify({displayName:name,country,language,bio,gender,avatarUrl})});
  const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not save profile');
  setMe(d.user);setAvatarFile(null);setPage('Discover');await loadProfiles();
 }catch(e){setError(e instanceof Error?e.message:'Could not save profile');}finally{setBusy(false);}}
 async function sendOtp(){
  setOtpBusy(true);setOtpNotice('');
  try{const r=await fetch(API+'/otp/send',{method:'POST',headers,body:JSON.stringify({channel:otpChannel})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not send OTP');setOtpNotice('Verification code sent. It expires in 10 minutes.');setOtpCode('');}
  catch(e){setOtpNotice(e instanceof Error?e.message:'Could not send OTP');}
  finally{setOtpBusy(false);}
 }
 async function verifyOtp(e:React.FormEvent){
  e.preventDefault();setOtpBusy(true);setOtpNotice('');
  try{const r=await fetch(API+'/otp/verify',{method:'POST',headers,body:JSON.stringify({channel:otpChannel,code:otpCode})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not verify OTP');setOtpEmailVerified(d.emailVerified===true);setOtpPhoneVerified(d.phoneVerified===true);if(d.rewardCoins)setOtpRewardClaimed(true);setOtpNotice(d.rewardCoins?'Contact verified. 20 coins have been added to your wallet.':'Contact verified successfully.');setOtpCode('');}
  catch(e){setOtpNotice(e instanceof Error?e.message:'Could not verify OTP');}
  finally{setOtpBusy(false);}
 }
 async function submitVerification(e:React.FormEvent){
  e.preventDefault();
  if(!verificationOrdinary||!verificationLive){setError('Choose both an ordinary photo and a live photo.');return;}
  setVerificationBusy(true);setError('');
  try{
   const form=new FormData();form.append('ordinaryPhoto',verificationOrdinary);form.append('livePhoto',verificationLive);
   const r=await fetch(API+'/verification/submit',{method:'POST',headers:{Authorization:'Bearer '+token},body:form});
   const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not submit verification');
   setVerificationStatus('pending');setVerificationNote('');setVerificationOrdinary(null);setVerificationLive(null);
  }catch(e){setError(e instanceof Error?e.message:'Could not submit verification');}
  finally{setVerificationBusy(false);}
 }
 function signOut(){if(token)fetch(API+'/auth/logout',{method:'POST',headers:{Authorization:'Bearer '+token}}).catch(()=>{});localStorage.removeItem('discover_token');setToken('');setMe(null);setAccountType('user');setGuestPermissions({});setGuestExpiresAt(null);setGuestUpgradeEnabled(false);setPage('Discover');setMode('login');setAuthScreen('welcome');}
 const filtered=profiles;
 const navAll=[['Discover',Compass],['Explore',Bookmark],['Randoms',Shuffle],['Chat',MessageCircle],['Live',Radio],['Wallet',Wallet],['Support',LifeBuoy],['Me',User]] as const;
 const nav=navAll.filter(([n])=>{if(n==='Discover')return platformConfig.discoverEnabled&&(accountType!=='guest'||guestCan('discover'));if(n==='Explore')return platformConfig.discoverEnabled&&(accountType!=='guest'||guestCan('discover'));if(n==='Randoms')return platformConfig.randomsEnabled&&(accountType!=='guest'||guestCan('randoms'));if(n==='Chat')return platformConfig.chatEnabled&&(accountType!=='guest'||guestCan('chat'));if(n==='Live')return platformConfig.liveEnabled&&(accountType!=='guest'||guestCan('liveViewing'));if(n==='Wallet')return platformConfig.walletEnabled&&(accountType!=='guest'||guestCan('coins'));if(n==='Support')return platformConfig.supportEnabled;return true;});
 const genderAvatar=(g?:string)=><div className={'avatar-fallback gender-'+(g||'other')}><span>{g==='male'?'♂':g==='female'?'♀':'●'}</span></div>;
 async function viewProfile(p:Profile){if(!guestCan('profileViewing')){setError('Profile viewing is disabled for Guest accounts.');return;}try{const r=await fetch(API+'/profiles/'+p.id,{headers:{Authorization:'Bearer '+token}});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not open profile');setSelected(d.profile);setPage('Discover');setError('');}catch(e){setError(e instanceof Error?e.message:'Could not open profile');}}
 const profileCard=(p:Profile)=><button className="person-card" key={p.id} disabled={!guestCan('profileViewing')} onClick={()=>viewProfile(p)}><div className="person-photo">{p.avatarUrl?<img src={p.avatarUrl} alt={p.displayName}/>:genderAvatar(p.gender)}<span className="photo-name">{p.displayName}<b>{p.language}</b><small>🌐 {countryLabel(p.country)}　<span className="level">{p.level}</span></small></span>{p.isLive&&<span className="live-tag">● LIVE</span>}</div><div className="person-meta"><b>{p.displayName} {p.accountKind&&p.accountKind!=='human'&&<span className="verified-badge">{p.accountKind==='ai'?'AI account':p.accountKind==='virtual'?'Virtual account':'Official account'}</span>} {p.verified&&<span className="verified-badge">✓ Verified</span>}</b>{p.bio&&<small className="person-bio">{p.bio}</small>}<span>{p.isOnline?'Online':'Discover member'} · {countryLabel(p.country)}</span></div></button>;
 return <main className={dark?'app dark':'app'}><aside className="sidebar"><div className="brand"><span className="brandmark">d.</span><b>discover</b></div><p className="muted label">MENU</p>{nav.map(([n,I])=><button className={page===n?'nav active':'nav'} onClick={()=>{setPage(n);setSelected(null);setLive(null)}} key={n}><I size={18}/>{n}</button>)}<div className="sidebottom"><button className="nav" onClick={()=>setDark(!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>} {dark?'Light mode':'Dark mode'}</button><small>discover · early access</small></div></aside><section className="content"><header><div><p className="eyebrow">YOUR SPACE TO EXPLORE</p><h1>{selected?'Profile':live?'Live room':page}</h1></div><button className="theme" onClick={()=>setDark(!dark)}>{dark?<Sun/>:<Moon/>}</button></header>{platformConfig.maintenanceMode&&token&&<div className="verification-panel"><b>Maintenance mode</b><p>{platformConfig.maintenanceMessage}</p></div>}
 {error&&token&&<p className="form-error">{error}</p>}
 {!token&&<div className="auth-card welcome-card">
  <div className="auth-mark">d.</div>
  {authScreen==='welcome'?<>
   <h2>Welcome to Discover</h2>
   <p>Meet people, explore new connections and discover the world.</p>
   <div className="welcome-actions">
    <button className="secondary full" disabled type="button">Continue with Google <small>Coming soon</small></button>
    <button className="secondary full" disabled={guestActionBusy} type="button" onClick={createGuest}>{guestActionBusy?'Creating Guest session…':'Continue as Guest'}</button>
    <button className="primary full" type="button" onClick={()=>{setMode('login');setError('');setAuthScreen('form')}}>Login with Phone / Email</button>
    {error&&<p className="form-error">{error}</p>}
   </div>
   <button className="text-button" type="button" onClick={()=>{setMode('register');setError('');setAuthScreen('form')}}>New to Discover? Create an account</button>
  </>:<>
   <h2>{mode==='register'?'Create your account':'Welcome back'}</h2>
   <p>{mode==='register'?'Join Discover and meet people around the world.':'Login with your registered email or phone.'}</p>
   <form onSubmit={submitAuth}>
    {mode==='register'?<>
     <input required minLength={2} maxLength={50} placeholder="Your name" value={name} onChange={e=>setName(e.target.value)}/>
     <input type="email" placeholder="Email address (optional)" value={email} onChange={e=>setEmail(e.target.value)}/>
     <input type="tel" placeholder="Phone number (optional)" value={phone} onChange={e=>setPhone(e.target.value)}/>
     <label>Date of birth · You must be 18 or older</label>
     <input type="date" required value={birthday} onChange={e=>setBirthday(e.target.value)}/>
     <input placeholder="Referral code (optional)" maxLength={16} value={referralCode} onChange={e=>setReferralCode(e.target.value.toUpperCase())}/>
    </>:<input required placeholder="Email or phone" value={identity} onChange={e=>setIdentity(e.target.value)}/>}
    <input type="password" minLength={8} maxLength={200} required placeholder="Password (at least 8 characters)" value={password} onChange={e=>setPassword(e.target.value)}/>
    {error&&<p className="form-error">{error}</p>}
    <button className="primary full" disabled={busy}>{busy?'Please wait...':mode==='register'?'Create account':'Sign in'}</button>
   </form>
   <button className="text-button" type="button" onClick={()=>{setMode(mode==='register'?'login':'register');setError('')}}>{mode==='register'?'Already have an account? Sign in':'New to Discover? Create an account'}</button>
   <button className="text-button" type="button" onClick={()=>{setAuthScreen('welcome');setError('')}}>← Back to Welcome</button>
  </>}
 </div>}
 {token&&page==='Me'&&(accountType==='guest'&&!guestCan('profileEditing')?<div className="profile-form guest-panel"><div className="eyebrow">TEMPORARY GUEST ACCOUNT</div><h2>Welcome, {me?.displayName||'Guest'}</h2><p>Your Guest account is temporary and is not listed as a normal Discover user.</p><div className="info-row"><span>Session expires</span><b>{guestExpiresAt?new Date(guestExpiresAt).toLocaleString():'At session expiry'}</b></div><h3>Enabled capabilities</h3><p>{Object.entries(guestPermissions).filter(([,v])=>v).map(([k])=>k).join(', ')||'No capabilities enabled by the Super Admin.'}</p>{guestUpgradeEnabled&&<form onSubmit={upgradeGuest}><h3>Upgrade to a full account</h3><input type="email" placeholder="Email (optional)" value={upgradeEmail} onChange={e=>setUpgradeEmail(e.target.value)}/><input placeholder="Phone (optional)" value={upgradePhone} onChange={e=>setUpgradePhone(e.target.value)}/><input type="password" minLength={8} required placeholder="Create password (8+ characters)" value={upgradePassword} onChange={e=>setUpgradePassword(e.target.value)}/><button className="primary full" disabled={guestActionBusy||(!upgradeEmail.trim()&&!upgradePhone.trim())}>{guestActionBusy?'Upgrading…':'Upgrade account'}</button></form>}{error&&<p className="form-error">{error}</p>}<button className="text-button" onClick={signOut}><LogOut size={15}/> Sign out</button></div>:<div className="profile-form"><div className="eyebrow">YOUR PUBLIC PROFILE</div><section className="verification-panel"><div className="eyebrow">COMMUNITY</div><h3>Followers & Following</h3><div className="profile-actions"><button type="button" className="secondary" onClick={()=>loadFollowList("followers")}>Followers</button><button type="button" className="secondary" onClick={()=>loadFollowList("following")}>Following</button></div>{followListBusy?<p className="muted">Loading…</p>:<div>{followListUsers.map(user=><button type="button" className="text-button" key={user.id} onClick={async()=>{try{const r=await fetch(API+"/profiles/"+user.id,{headers});const d=await r.json();if(r.ok&&d.profile){setSelected(d.profile);setPage("Discover");}}catch{}}}>{user.displayName||"Discover user"}</button>)}{!followListUsers.length&&<p className="muted">No {followListType} yet.</p>}</div>}</section><section className="verification-panel"><div className="eyebrow">PROFILE ACTIVITY</div><h3>Who viewed your profile</h3>{profileVisitsBusy?<p className="muted">Loading…</p>:profileVisits.length?profileVisits.map(visitor=><button type="button" className="chat-list" key={visitor.id} onClick={async()=>{try{const r=await fetch(API+"/profiles/"+visitor.id,{headers});const d=await r.json();if(r.ok&&d.profile){setSelected(d.profile);setPage("Discover");}}catch{}}}>{visitor.avatarUrl?<img src={visitor.avatarUrl} alt=""/>:<User size={22}/>}<div><b>{visitor.displayName}</b><small>Viewed {new Date(visitor.lastViewedAt).toLocaleString()}</small></div></button>):<p className="muted">No profile visits in the last 90 days.</p>}</section><section className="verification-panel"><div className="eyebrow">GIFT INBOX</div><h3>Gifts received</h3>{receivedGiftsBusy?<p className="muted">Loading…</p>:receivedGifts.length?receivedGifts.map(gift=><div className="info-row" key={gift.id}><span>{gift.senderAvatar?<img className="mini-avatar" src={gift.senderAvatar} alt=""/>:null}<b>{gift.senderName}</b><small>{gift.giftName} × {gift.quantity} · {gift.totalCoins.toLocaleString()} coins · +{Number(gift.diamondReward||0).toLocaleString()} Diamonds</small><small>{gift.createdAt?new Date(gift.createdAt).toLocaleString():'—'}</small></span><b>{gift.giftId==='rose'?'🌹':gift.giftId==='heart'?'💖':gift.giftId==='coffee'?'☕':gift.giftId==='crown'?'👑':gift.giftId==='diamond'?'💎':'🎁'}</b></div>):<p className="muted">No gifts received yet.</p>}</section><section className="verification-panel"><div className="eyebrow">ACTIVITY</div><h3>Notifications {notificationUnread>0?"("+notificationUnread+" new)":""}</h3>{notificationItems.length>0&&<button type="button" className="text-button" onClick={markNotificationsRead}>Mark all as read</button>}{notificationItems.map(item=><div className="info-row" key={item.id}><span><b>{item.actorName}</b><small>{item.type==='new_follower'?'New follower':item.type==='gift_received'?'Gift received':item.type==='live_event_started'?'Live event started':item.type==='live_started'?'Live started':'Discover activity'}</small><small>{item.message}</small><small>{item.createdAt?new Date(item.createdAt).toLocaleString():'—'}</small></span><b>{item.read?'Read':'New'}</b></div>)}{!notificationItems.length&&<p className="muted">No notifications yet.</p>}</section><section className="verification-panel"><div className="eyebrow">CREATOR & PARTNER PROGRAM</div><h3>Agent Program</h3>{!agentSummary?<><p className="muted">Apply to become a Discover Agent. Your application will be reviewed by the Admin team.</p><form onSubmit={applyForAgent}><label>Why would you like to become an Agent? (optional)</label><textarea maxLength={1000} value={agentApplyMessage} onChange={e=>setAgentApplyMessage(e.target.value)} placeholder="Tell us about your audience or community…"/><button className="primary full" disabled={agentBusy}>{agentBusy?'Submitting…':'Apply for Agent account'}</button></form></>:<><div className="info-row"><span>Application status</span><b>{agentSummary.status.replace('_',' ')}</b></div>{agentSummary.status==='approved'&&<><div className="info-row"><span>Agent referral code</span><b>{agentSummary.code} <button type="button" className="text-button" onClick={()=>navigator.clipboard.writeText(agentSummary.code)}>Copy</button></b></div><div className="info-row"><span>Referred registrations</span><b>{agentSummary.referralCount}</b></div><div className="info-row"><span>Commission rate</span><b>{agentSummary.commissionRate}%</b></div><div className="info-row"><span>Commission balance (BDT)</span><b>৳{agentSummary.commissionBalance.toLocaleString()}</b></div><p className="muted">Earn the configured commission percentage when a referred user completes an approved BDT recharge. Payout is currently handled manually by the platform.</p><h4>Commission history</h4>{agentSummary.transactions?.length?agentSummary.transactions.map(t=><div className="wallet-transaction" key={t.id}><div><b>{t.amount>0?'+':''}৳{t.amount.toLocaleString()} commission</b><small>{t.reason}</small><small>{t.source||'commission'} · {t.status||'completed'}</small><small>{t.createdAt?new Date(t.createdAt).toLocaleString():'—'}</small></div><strong>৳{t.balanceAfter.toLocaleString()}</strong></div>):<p className="muted">No commission transactions yet.</p>}</>}{agentSummary.reviewNote&&<p className="muted">Admin note: {agentSummary.reviewNote}</p>}{agentSummary.status==='rejected'&&<form onSubmit={applyForAgent}><label>Reapply message</label><textarea maxLength={1000} value={agentApplyMessage} onChange={e=>setAgentApplyMessage(e.target.value)}/><button className="secondary" disabled={agentBusy}>{agentBusy?'Submitting…':'Reapply after review period'}</button></form>}</>}{agentNotice&&<p className="muted">{agentNotice}</p>}</section><section className="verification-panel"><div className="eyebrow">ACCOUNT SECURITY</div><h3>Active sessions</h3><p className="muted">Review signed-in sessions and revoke access on other devices.</p><button className="secondary" disabled={sessionsBusy} onClick={revokeOtherSessions}>Sign out all other devices</button>{userSessions.map(session=><div className="info-row" key={session.id}><span><b>{session.current?'This device':'Other session'}</b><small>Started {session.createdAt?new Date(session.createdAt).toLocaleString():'—'}</small><small>Expires {new Date(session.expiresAt).toLocaleString()}</small></span>{!session.current&&<button className="text-button" disabled={sessionsBusy} onClick={()=>revokeSession(session.id)}>Revoke</button>}</div>)}{!userSessions.length&&!sessionsBusy&&<p className="muted">No active sessions found.</p>}{sessionsNotice&&<p className="muted">{sessionsNotice}</p>}</section><section className="verification-panel"><div className="eyebrow">CALL PREFERENCES</div><h3>Your Audio / Video Call Rates</h3><p className="muted">Set your preferred per-minute rates. Actual calling and billing will be enabled after the real-time calling service is implemented.</p><form onSubmit={saveCallRates}><label>Audio call · coins per minute</label><input type="number" min="0" max="10000" step="1" value={audioCallRate} onChange={e=>setAudioCallRate(Number(e.target.value))}/><label>Video call · coins per minute</label><input type="number" min="0" max="10000" step="1" value={videoCallRate} onChange={e=>setVideoCallRate(Number(e.target.value))}/><button className="secondary full" disabled={callRateBusy}>{callRateBusy?'Saving…':'Save call rates'}</button></form>{callRateNotice&&<p className="muted">{callRateNotice}</p>}</section><section className="verification-panel"><div className="eyebrow">ACCOUNT PRIVACY</div><h3>Profile Privacy Settings</h3><label>Who can view your profile?</label><select value={profilePrivacy.visibility} disabled={privacyBusy} onChange={e=>savePrivacy({...profilePrivacy,visibility:e.target.value as ProfilePrivacy['visibility']})}><option value="public">Everyone</option><option value="followers">Followers only</option><option value="private">Private · only me</option></select><label className="privacy-toggle"><input type="checkbox" checked={profilePrivacy.allowProfileVisits} disabled={privacyBusy} onChange={e=>savePrivacy({...profilePrivacy,allowProfileVisits:e.target.checked})}/> Allow others to see who visited my profile</label><p className="muted">Blocked users cannot view your profile. Followers-only profiles are visible only to approved followers. Private profiles are hidden from Discover and profile search.</p>{privacyNotice&&<p className="muted">{privacyNotice}</p>}</section><h2>{me?.displayName?'Edit your profile':'Create your profile'}</h2>{me?.userId&&<p className="muted">Discover ID: <b>{me.userId}</b> <button type="button" className="text-button" onClick={()=>navigator.clipboard.writeText(me.userId||'')}>Copy ID</button></p>}{me?.referralCode&&<div className="referral-panel"><p>Referral code: <b>{me.referralCode}</b> <button type="button" className="text-button" onClick={()=>navigator.clipboard.writeText(me.referralCode||'')}>Copy code</button></p><p>Successful referrals: <b>{me.referralCount||0}</b></p><button type="button" className="secondary" onClick={()=>navigator.clipboard.writeText(location.origin+'/?ref='+me.referralCode)}>Copy referral link</button></div>}<p>Complete your details so other people can discover you.</p><form onSubmit={saveProfile}><label>Display name</label><input required minLength={2} maxLength={50} value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/><label>Profile photo</label>{(accountType!=='guest'||guestCan('imageUploads'))&&<><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setAvatarFile(e.target.files?.[0]||null)}/><small className="upload-hint">JPG, PNG or WebP · Maximum 5 MB</small></>}{(avatarPreview||me?.avatarUrl)&&<img className="avatar-preview" src={avatarPreview||me?.avatarUrl} alt="Profile preview"/>}<label>Gender</label><select value={gender} onChange={e=>setGender(e.target.value)}><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select><label>Country</label><select required value={country} onChange={e=>setCountry(e.target.value)}><option value="">Select your country</option>{COUNTRY_OPTIONS.map(c=><option key={c.code} value={c.code}>{countryLabel(c.code)} ({c.code})</option>)}</select><label>Language</label><input required value={language} onChange={e=>setLanguage(e.target.value)} placeholder="English, Bangla..."/><label>About you</label><textarea maxLength={300} value={bio} onChange={e=>setBio(e.target.value)} placeholder="Tell people about yourself"/>{error&&<p className="form-error">{error}</p>}<button className="primary full" disabled={busy}>{busy?'Saving...':'Save profile'}</button></form>{accountType==='user'&&<section className="verification-panel"><div className="eyebrow">PROFILE VERIFICATION</div><h3>Verification Center</h3>{verificationStatus==='verified'?<p className="verified-label">✓ Your profile is verified.</p>:verificationStatus==='pending'?<p className="muted">Your photos have been submitted. Admin review is pending.</p>:<><p className="muted">Upload one ordinary photo and one live photo. Both are private and visible only to authorized verification reviewers.</p>{verificationStatus==='rejected'&&<p className="form-error">Previous request was rejected. {verificationNote}</p>}<form onSubmit={submitVerification}><label>Ordinary photo</label><input type="file" accept="image/jpeg,image/png,image/webp" required onChange={e=>setVerificationOrdinary(e.target.files?.[0]||null)}/><label>Live photo</label><input type="file" accept="image/jpeg,image/png,image/webp" required onChange={e=>setVerificationLive(e.target.files?.[0]||null)}/><small className="upload-hint">JPG, PNG or WebP · Maximum 5 MB per photo</small><button className="primary full" disabled={verificationBusy}>{verificationBusy?'Submitting…':'Submit for verification'}</button></form></>}</section>}{accountType==='user'&&<section className="verification-panel"><div className="eyebrow">CONTACT SECURITY</div><h3>Email / Phone OTP</h3><p className="muted">Verify one contact to receive the one-time 20 coin reward. Your code expires in 10 minutes.</p><div className="info-row"><span>Email</span><b>{otpEmail||'Not added'} {otpEmailVerified?'✓ Verified':''}</b></div><div className="info-row"><span>Phone</span><b>{otpPhone||'Not added'} {otpPhoneVerified?'✓ Verified':''}</b></div><label>Verification method</label><select value={otpChannel} onChange={e=>{setOtpChannel(e.target.value as 'email'|'phone');setOtpCode('');setOtpNotice('');}}><option value="email" disabled={!otpEmail}>Email OTP</option><option value="phone" disabled={!otpPhone}>Phone / SMS OTP</option></select><button type="button" className="secondary full" disabled={otpBusy||((otpChannel==='email'&&otpEmailVerified)||(otpChannel==='phone'&&otpPhoneVerified))||(!otpEmail&&!otpPhone)} onClick={sendOtp}>{otpBusy?'Please wait…':'Send verification code'}</button><form onSubmit={verifyOtp}><input inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" placeholder="Enter 6-digit code" value={otpCode} onChange={e=>setOtpCode(e.target.value.replace(/\D/g,'').slice(0,6))}/><button className="primary full" disabled={otpBusy||otpCode.length!==6}>{otpBusy?'Verifying…':'Verify code'}</button></form>{otpNotice&&<p className="muted">{otpNotice}</p>}{otpRewardClaimed&&<p className="verified-label">✓ One-time OTP reward claimed</p>}</section>}{error&&<p className="form-error">{error}</p>}<button className="text-button" onClick={signOut}><LogOut size={15}/> Sign out</button></div>)}
 {token&&page==='Me'&&accountType==='guest'&&guestCan('profileEditing')&&guestUpgradeEnabled&&<div className="profile-form guest-upgrade"><h3>Upgrade to a full account</h3><p>Keep your account by adding a verified contact and password.</p><form onSubmit={upgradeGuest}><input type="email" placeholder="Email (optional)" value={upgradeEmail} onChange={e=>setUpgradeEmail(e.target.value)}/><input placeholder="Phone (optional)" value={upgradePhone} onChange={e=>setUpgradePhone(e.target.value)}/><input type="password" minLength={8} required placeholder="Create password (8+ characters)" value={upgradePassword} onChange={e=>setUpgradePassword(e.target.value)}/><button className="primary full" disabled={guestActionBusy||(!upgradeEmail.trim()&&!upgradePhone.trim())}>{guestActionBusy?'Upgrading…':'Upgrade account'}</button></form></div>}
 {token&&page==='Explore'&&guestCan('discover')&&<section className="catalog-page"><div className="sectionhead"><div><p className="eyebrow">APPS · WEBSITES · TOOLS</p><h2>Explore the catalog</h2><p className="muted">Curated resources selected by Discover Admin.</p></div><div className="catalog-actions"><button className="secondary" onClick={()=>{setCatalogSavedOnly(false);loadCatalog();}}>All listings</button><button className="secondary" disabled={accountType==='guest'} onClick={loadCatalogBookmarks}>Saved listings</button><button className="secondary" onClick={loadCatalog}>Refresh</button></div></div><div className="catalog-controls"><input placeholder="Search listings, descriptions or tags" value={catalogQuery} onChange={e=>setCatalogQuery(e.target.value)} onKeyDown={e=>e.key==='Enter'&&loadCatalog()}/><select value={catalogCategory} onChange={e=>{setCatalogCategory(e.target.value);}}><option value="all">All categories</option><option value="app">Apps</option><option value="website">Websites</option><option value="tool">Tools</option></select><button className="primary" onClick={loadCatalog}>Search</button></div>{catalogMessage&&<p className="muted">{catalogMessage}</p>}{catalogBusy?<p className="muted">Loading catalog…</p>:<div className="catalog-grid">{catalogListings.map(item=><article className="catalog-card" key={item.id}>{item.imageUrl&&<img className="catalog-image" src={item.imageUrl} alt=""/>}<div className="catalog-card-body"><span className="pill">{item.category}</span><h3>{item.title}</h3><p>{item.description}</p><small>★ {item.averageRating?item.averageRating.toFixed(1):'No rating'} · {item.reviewCount} reviews</small>{!!item.tags.length&&<div className="catalog-tags">{item.tags.map(tag=><span key={tag}>#{tag}</span>)}</div>}<div className="catalog-actions"><button className="secondary" onClick={()=>toggleCatalogBookmark(item)} disabled={accountType==='guest'}><Bookmark size={15}/>{item.bookmarked?'Saved':'Save'}</button><button className="secondary" onClick={()=>setCatalogReview({id:item.id,rating:5,comment:''})} disabled={accountType==='guest'}><Star size={15}/> Review</button><a href={item.targetUrl} target="_blank" rel="noopener noreferrer">Open <ExternalLink size={14}/></a></div></div></article>)}</div>}{!catalogBusy&&!catalogListings.length&&<p className="muted">No listings found yet.</p>}{catalogReview&&<div className="modal-backdrop"><form className="profile-form" onSubmit={e=>{e.preventDefault();submitCatalogReview();}}><h3>Write a review</h3><label>Rating</label><select value={catalogReview.rating} onChange={e=>setCatalogReview(v=>v?{...v,rating:Number(e.target.value)}:v)}>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} stars</option>)}</select><textarea maxLength={1000} placeholder="Share your experience (optional)" value={catalogReview.comment} onChange={e=>setCatalogReview(v=>v?{...v,comment:e.target.value}:v)}/><div className="profile-actions"><button className="primary">Save review</button><button type="button" className="secondary" onClick={()=>setCatalogReview(null)}>Cancel</button></div></form></div>}</section>}
 {token&&page==='Discover'&&!selected&&guestCan('discover')&&<><section className="hero"><div><span className="pill">✦ Meet people around the world</span><h2>Discover your<br/><em>next connection.</em></h2><p>Find people, start conversations and join live rooms.</p></div></section><div className="ad-campaign-list">{adCampaigns.map(ad=><a className="ad-campaign" key={ad.id} href={ad.targetUrl} target="_blank" rel="noopener noreferrer" onClick={()=>fetch(API+'/features/ads/'+ad.id+'/click',{method:'POST',headers}).catch(()=>undefined)}>{ad.imageUrl&&<img src={ad.imageUrl} alt=""/>}<div><small>SPONSORED</small><b>{ad.title}</b>{ad.body&&<p>{ad.body}</p>}</div></a>)}</div>{guestCan('search')&&<div className="search"><Search size={18}/><input placeholder="Search people, countries or languages..." value={query} onChange={e=>setQuery(e.target.value)}/></div>}<div className="sectionhead"><div><p className="eyebrow">COMMUNITY</p><h2>Discover people</h2></div><span className="muted">{filtered.length} profiles</span></div><div className="people-grid">{filtered.map(profileCard)}</div>{!filtered.length&&<p className="muted">No profiles found yet. Complete your profile to appear here.</p>}</>}
 {token&&selected&&<div className="profile-view"><button className="back" onClick={()=>setSelected(null)}><ArrowLeft size={16}/> Back</button><div className="profile-cover">{selected.avatarUrl?<img src={selected.avatarUrl} alt={selected.displayName}/>:genderAvatar(selected.gender)}<div className="profile-overlay"><h2>{selected.displayName} {selected.accountKind&&selected.accountKind!=='human'&&<span className="verified-badge">{selected.accountKind==='ai'?'AI account':selected.accountKind==='virtual'?'Virtual account':'Official account'}</span>} {selected.verified&&<span className="verified-badge">✓ Verified</span>}</h2><p>{countryLabel(selected.country)} · {selected.level}</p>{selected.userId&&<p>Discover ID: <b>{selected.userId}</b> <button type="button" className="text-button" onClick={()=>navigator.clipboard.writeText(selected.userId||'')}>Copy ID</button></p>}</div></div><div className="profile-actions">{guestCan('follow')&&<button className="secondary" onClick={toggleFollow} disabled={featureBusy}>{isFollowing?'Following · Unfollow':'Follow'} · {followerCount}</button>}{guestCan('chat')&&!isBlocked&&<button className="primary" onClick={()=>openChat(selected)}><MessageCircle size={16}/> Message</button>}<button className="secondary" onClick={toggleBlock} disabled={featureBusy}>{isBlocked?"Unblock user":"Block user"}</button><button className="secondary" onClick={reportSelected} disabled={featureBusy}>Report user</button>{guestCan('audioCalls')&&<button className="secondary" disabled title="Calling service is not implemented yet"><Phone size={16}/> Audio · {selected.audioCallRate??10} coins/min</button>}{guestCan('videoCalls')&&<button className="secondary" disabled title="Calling service is not implemented yet"><Video size={16}/> Video · {selected.videoCallRate??25} coins/min</button>}{selected.isLive&&guestCan('liveViewing')&&<button className="live-button" onClick={()=>setLive(selected)}><Video size={16}/> Join Live</button>}</div>{guestCan('gifts')&&guestCan('coins')&&<div className="profile-info"><h3>Send a virtual gift</h3><p>Choose a gift and quantity. The coin cost is shown before sending.</p><label>Quantity</label><select value={giftQuantity} onChange={e=>setGiftQuantity(Number(e.target.value))}>{[1,2,3,5,10,20].map(n=><option key={n} value={n}>{n}</option>)}</select><div className="profile-actions">{giftCatalog.map(g=><button className="secondary" key={g.id} disabled={featureBusy} onClick={()=>sendGift(g.id)}>{g.emoji} {g.name} · {(g.coinCost*giftQuantity).toLocaleString()} coins</button>)}</div></div>}{featureMessage&&<p className="form-error">{featureMessage}</p>}<div className="profile-info"><p>{selected.bio||'No bio yet.'}</p><div className="info-row"><span>Language</span><b>{selected.language}</b></div><div className="info-row"><span>Country</span><b>{countryLabel(selected.country)}</b></div></div></div>}
 {token&&page==='Randoms'&&platformConfig.randomsEnabled&&guestCan('randoms')&&<div className="profile-form random-match"><div className="eyebrow">RANDOM DISCOVERY</div><h2>Find someone new</h2><p>Choose optional filters. Discover will select a random eligible profile and avoid showing the same profile again during this session.</p>{guestCan('profileViewing')?<><label>Gender</label><select value={randomGender} onChange={e=>{setRandomGender(e.target.value);setRandomSeen([]);}}><option value="">Any gender</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select><label>Country</label><select value={randomCountry} onChange={e=>{setRandomCountry(e.target.value);setRandomSeen([]);}}><option value="">Any country</option>{COUNTRY_OPTIONS.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select><label>Language</label><input maxLength={40} placeholder="Any language" value={randomLanguage} onChange={e=>{setRandomLanguage(e.target.value);setRandomSeen([]);}}/><div className="random-actions"><button className="primary" onClick={findRandomProfile} disabled={randomBusy}>{randomBusy?'Finding someone…':'Random profile'}</button><button className="secondary" onClick={loadRandomMatches} disabled={randomMatchesBusy}>{randomMatchesBusy?'Finding matches…':'Find matches'}</button></div><p className="muted">{randomSeen.length} profiles viewed in this session.</p>{randomMatches.length>0&&<section className="random-results"><h3>Suggested matches</h3><div className="random-match-grid">{randomMatches.map(p=><button className="random-match-card" key={p.id} onClick={()=>viewProfile(p)}><div className="random-match-avatar">{p.avatarUrl?<img src={p.avatarUrl} alt=""/>:genderAvatar(p.gender)}</div><div><b>{p.displayName}</b><small>{countryLabel(p.country)} · {p.language||'Language not set'}</small><span>{p.matchScore}% match</span>{!!p.matchReasons?.length&&<small>{p.matchReasons.join(' · ')}</small>}</div></button>)}</div></section>}</>:<p className="muted">Profile viewing is disabled for Guest accounts.</p>}{error&&<p className="form-error">{error}</p>}</div>}
 {token&&page==='Chat'&&platformConfig.chatEnabled&&guestCan('chat')&&!chat&&!activeGroup&&<div className="chat-inbox">
 {accountType!=='guest'&&<section className="group-create">
  <div className="sectionhead"><div><p className="eyebrow">GROUP CHAT</p><h2>Create a group</h2></div><span className="muted">Up to 50 members</span></div>
  <form onSubmit={createChatGroup}>
   <input required minLength={3} maxLength={80} placeholder="Group name" value={groupName} onChange={e=>setGroupName(e.target.value)}/>
   <input placeholder="Invite Discover User IDs (DC…); separate with commas" value={groupMemberIds} onChange={e=>setGroupMemberIds(e.target.value)}/>
   <small className="muted">Use each member’s public Discover User ID. You are added automatically.</small>
   <button className="primary" disabled={groupBusy||!groupName.trim()}>{groupBusy?'Creating…':'Create group'}</button>
  </form>
  {groupNotice&&<p className="muted">{groupNotice}</p>}
  <div className="sectionhead"><div><p className="eyebrow">YOUR GROUPS</p><h2>Group conversations</h2></div><span className="muted">{chatGroups.length} groups</span></div>
  {chatGroups.map(group=><button className="chat-list" key={group.id} onClick={()=>openGroup(group)}>
   <span className="group-avatar">{group.name.slice(0,1).toUpperCase()}</span>
   <div><b>{group.name}</b><small>{group.lastMessage?.text||group.members.length+' members'}</small></div>
   <span>Open group</span>
  </button>)}
  {!chatGroups.length&&<p className="muted">No group conversations yet.</p>}
 </section>}
 <div className="sectionhead">
  <div><p className="eyebrow">PRIVATE MESSAGES</p><h2>Your conversations</h2></div>
  <span className="muted">{chatPeers.length} chats</span>
 </div>
 {chatPeers.map(({profile,last})=><button className="chat-list" key={profile!.id} onClick={()=>openChat(profile!)}>
  {profile!.avatarUrl?<img src={profile!.avatarUrl} alt=""/>:genderAvatar(profile!.gender)}
  <div><b>{profile!.displayName}</b><small>{last!.from===me?.id?'You: ':''}{last!.text}</small></div>
  <span>{last!.seenAt?'Seen':'Open chat'}</span>
 </button>)}
 {!chatPeers.length&&<div className="empty"><MessageCircle/><h2>No conversations yet</h2><p>Open a profile in Discover and tap Message to start chatting.</p></div>}
 </div>}

 {token&&page==='Chat'&&guestCan('chat')&&activeGroup&&!chat&&<div className="chatbox">
  <div className="chathead"><button className="back" onClick={()=>setActiveGroup(null)}><ArrowLeft size={16}/></button><div><b>{activeGroup.name}</b><small>{activeGroup.members.length} members · {chatConnected?'Connected':'Connecting…'}</small></div><button className="text-button" onClick={()=>setActiveGroup(null)}>Back</button></div>
  {activeGroup.ownerId===me?.id&&<form className="group-invite" onSubmit={addGroupMembers}><input placeholder="Add members by Discover User ID (DC…)" value={groupInviteIds} onChange={e=>setGroupInviteIds(e.target.value)}/><button className="secondary" disabled={groupBusy||!groupInviteIds.trim()}>{groupBusy?'Adding…':'Add members'}</button></form>}
  {groupNotice&&<p className="muted group-notice">{groupNotice}</p>}
  <div className="messages">
   {groupMessages.map(m=><div className={'bubble '+(m.senderId===me?.id?'outgoing':'incoming')} key={m.id}><div>{m.text}</div><small>{activeGroup.members.find(member=>member.id===m.senderId)?.displayName||'Member'} · {new Date(m.createdAt).toLocaleString([], {hour:'2-digit',minute:'2-digit'})}</small></div>)}
   {!groupMessages.length&&<p className="muted">No group messages yet. Start the conversation.</p>}
  </div>
  <form className="composer" onSubmit={sendGroupMessage}><input maxLength={2000} value={groupDraft} onChange={e=>setGroupDraft(e.target.value)} placeholder="Write a group message…" disabled={!chatConnected}/><button className="primary" disabled={!chatConnected||!groupDraft.trim()}>Send</button></form>
  {chatError&&<p className="form-error">{chatError}</p>}
 </div>}
 {token&&page==='Chat'&&guestCan('chat')&&chat&&<div className="chatbox">
  <div className="chathead">
   <button className="back" onClick={()=>setChat(null)}><ArrowLeft size={16}/></button>
   {chat.avatarUrl?<img src={chat.avatarUrl} alt=""/>:genderAvatar(chat.gender)}
   <div><b>{chat.displayName}</b><small>{chatConnected?'Connected':'Connecting…'}</small></div>
   {accountType!=='guest'&&<><button className="text-button" disabled={callBusy||!!callInfo&&callInfo.status!=='finished'} onClick={()=>startCall('audio')}><Phone size={16}/> Audio</button><button className="text-button" disabled={callBusy||!!callInfo&&callInfo.status!=='finished'} onClick={()=>startCall('video')}><Video size={16}/> Video</button></>}
   <button className="text-button" onClick={()=>setChat(null)}>Back</button>
  </div>
  {callInfo&&callInfo.status!=='finished'&&<section className="call-panel">
   <div className="sectionhead"><div><p className="eyebrow">{callInfo.kind.toUpperCase()} CALL</p><b>{callInfo.status==='incoming'?'Incoming call':callInfo.status==='ringing'?'Calling…':'Call connected'}</b><small>{callInfo.rate} coins per minute · caller pays</small></div></div>
   <audio ref={remoteAudio} autoPlay/>   {callInfo.kind==='video'&&<div className="call-video"><video ref={remoteVideo} autoPlay playsInline/><video ref={localVideo} autoPlay muted playsInline/></div>}
   {callInfo.message&&<p className="form-error">{callInfo.message}</p>}
   {callInfo.status==='incoming'?<div className="call-actions"><button className="primary" disabled={callBusy} onClick={acceptCall}>Accept</button><button className="secondary" onClick={finishCall}>Decline</button></div>:<button className="secondary" onClick={finishCall}>End call</button>}
  </section>}
  {callInfo?.status==='finished'&&<div className="call-summary"><b>Call ended</b><span>{callInfo.billedMinutes||0} minute(s) · {callInfo.chargedCoins||0} coins charged</span><button className="text-button" onClick={()=>setCallInfo(null)}>Dismiss</button></div>}
  <div className="messages">
   {chatMessages.filter(m=>
    (m.from===me?.id&&m.to===chat.id)||
    (m.to===me?.id&&m.from===chat.id)
   ).map(m=><div className={'bubble '+(m.from===me?.id?'outgoing':'incoming')} key={m.id}>
    <div>{m.text}</div>
    <small>
     {new Date(m.sentAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}
     {m.from===me?.id&&<>{' · '}{m.seenAt
      ?`Seen · deletes in ${Math.max(0,Math.ceil((m.seenAt+86400000-clock)/3600000))}h`
      :'Sent · waiting to be seen'}</>}
    </small>
   </div>)}
   {!chatMessages.some(m=>
    (m.from===me?.id&&m.to===chat.id)||
    (m.to===me?.id&&m.from===chat.id)
   )&&<p className="muted">No messages yet. Say hello!</p>}
  </div>
  <form className="composer" onSubmit={sendChat}>
   <input maxLength={2000} value={chatDraft} onChange={e=>setChatDraft(e.target.value)} placeholder="Write a message…" disabled={!chatConnected}/>
   <button className="primary" disabled={!chatConnected||!chatDraft.trim()}>Send</button>
  </form>
  {chatError&&<p className="form-error">{chatError}</p>}
 </div>}
 {token&&page==='Live'&&platformConfig.liveEnabled&&guestCan('liveViewing')&&<div className="live-panel">
  <div className="sectionhead"><div><p className="eyebrow">DISCOVER LIVE</p><h2>Live rooms</h2></div><button className="secondary" onClick={loadLiveRooms}>Refresh</button></div>
  {guestCan('liveHosting')&&<section className="live-creator-studio">
   <div className="sectionhead"><div><p className="eyebrow">CREATOR STUDIO</p><h2>Schedule a live event</h2></div><span className="muted">Up to 5 upcoming events</span></div>
   {!liveRoom&&<form className="live-event-form" onSubmit={createLiveEvent}>
    <input required maxLength={80} placeholder="Event title" value={liveEventTitle} onChange={e=>setLiveEventTitle(e.target.value)}/>
    <select value={liveEventCategory} onChange={e=>setLiveEventCategory(e.target.value)}><option>General</option><option>Music</option><option>Gaming</option><option>Talk</option><option>Education</option><option>Other</option></select>
    <textarea maxLength={500} rows={2} placeholder="What will you stream? (optional)" value={liveEventDescription} onChange={e=>setLiveEventDescription(e.target.value)}/>
    <label>Scheduled start <input type="datetime-local" required min={toLocalDateTimeInput(new Date(Date.now()+5*60*1000))} value={liveEventScheduledAt} onChange={e=>setLiveEventScheduledAt(e.target.value)}/></label>
    <button className="primary" disabled={liveEventBusy||!liveEventTitle.trim()||!liveEventScheduledAt}>{liveEventBusy?'Saving…':'Schedule event'}</button>
   </form>}
   {liveEventNotice&&<p className="muted">{liveEventNotice}</p>}
   <div className="live-event-list"><h3>Your creator schedule</h3>
    {myLiveEvents.map(event=><article className="live-event-card" key={event.id}><div><b>{event.title}</b><small>{new Date(event.scheduledAt).toLocaleString()} · {event.category}</small>{event.description&&<small>{event.description}</small>}<small>Status: {event.status}</small></div><div>{event.status==='scheduled'&&<><button className="primary" disabled={liveEventBusy||new Date(event.scheduledAt).getTime()>Date.now()+15*60*1000||new Date(event.scheduledAt).getTime()<Date.now()-2*60*60*1000} onClick={()=>startLiveEvent(event)}>Go live</button><button className="text-button" disabled={liveEventBusy} onClick={()=>cancelLiveEvent(event)}>Cancel</button></>}</div></article>)}
    {!myLiveEvents.length&&<p className="muted">You have no scheduled events.</p>}
   </div>
  </section>}
  <section className="live-upcoming-events"><div className="sectionhead"><div><p className="eyebrow">COMMUNITY SCHEDULE</p><h2>Upcoming live events</h2></div><button className="secondary" onClick={loadLiveEvents}>Refresh events</button></div>
   {liveEvents.map(event=><article className="live-event-card" key={event.id}><div><b>{event.title}</b><small>{event.hostName} · {event.category}</small><small>{new Date(event.scheduledAt).toLocaleString()}</small>{event.description&&<small>{event.description}</small>}</div><span className="live-event-status">{event.status==='live'?'LIVE NOW':'Scheduled'}</span></article>)}
   {!liveEvents.length&&<p className="muted">No upcoming live events.</p>}
  </section>
  {guestCan('liveHosting')&&!liveRoom&&<form className="live-create" onSubmit={createLiveRoom}><input maxLength={80} required placeholder="Live room title" value={liveRoomTitle} onChange={e=>setLiveRoomTitle(e.target.value)}/><select value={liveRoomCategory} onChange={e=>setLiveRoomCategory(e.target.value)}><option>General</option><option>Music</option><option>Gaming</option><option>Talk</option><option>Education</option><option>Other</option></select><button className="primary" disabled={liveBusy||!liveRoomTitle.trim()}>{liveBusy?'Starting…':'Create live room'}</button></form>}
  {liveRoom&&<section className="live-active"><p className="eyebrow">{liveRoom.hostId===me?.id?'YOUR LIVE ROOM':'JOINED ROOM'}</p><h3>{liveRoom.title}</h3><p>{liveRoom.viewerCount||0} viewers · {liveRoom.category}</p><div className="live-media-stage"><video ref={liveLocalVideoRef} autoPlay playsInline muted className="live-local-video"/><div ref={liveRemoteContainerRef} className="live-remote-media"/><p className="live-media-status">{liveMediaStatus}</p></div>{liveRoom.hostId===me?.id?<><div className="live-studio-controls"><button className="secondary" disabled={!liveRoom.mediaAvailable||!liveKitRoomRef.current} onClick={toggleLiveCamera}>{liveCameraEnabled?'Turn camera off':'Turn camera on'}</button><button className="secondary" disabled={!liveRoom.mediaAvailable||!liveKitRoomRef.current} onClick={toggleLiveMicrophone}>{liveMicrophoneEnabled?'Mute microphone':'Unmute microphone'}</button></div><button className="admin-danger" disabled={liveBusy} onClick={endLiveRoom}>End live room</button></>:<button className="secondary" disabled={liveBusy} onClick={leaveLiveRoom}>Leave room</button>}</section>}
  {liveNotice&&<p className="muted">{liveNotice}</p>}
  <div className="live-room-grid">{liveRooms.filter(room=>!liveRoom||room.id!==liveRoom.id).map(room=><article className="live-room-card" key={room.id}><div className="live-room-avatar">{room.hostAvatar?<img src={room.hostAvatar} alt=""/>:<Radio/>}</div><div><b>{room.title}</b><small>{room.hostName} · {room.category}</small><small>{room.viewerCount} viewers</small></div><div className="live-room-actions"><button className="primary" disabled={liveBusy||room.hostId===me?.id} onClick={()=>joinLiveRoom(room)}>Join</button><button className="text-button" disabled={liveBusy} onClick={()=>reportLiveRoom(room)}>Report</button></div></article>)}</div>
  {!liveRooms.length&&!liveRoom&&<div className="empty"><Radio/><h2>No live rooms right now</h2><p>When a host starts a room, it will appear here.</p></div>}
  <p className="muted">LiveKit media uses server-issued, short-lived room tokens. If the media server is unavailable, room controls remain available but broadcasting will not start.</p>
 </div>}
 {token&&page==='Wallet'&&platformConfig.walletEnabled&&accountType==='guest'&&guestCan('coins')&&<div className="wallet-panel"><div className="sectionhead"><div><p className="eyebrow">SEPARATE GUEST WALLET</p><h2>Guest coin balance</h2></div><button className="secondary" onClick={loadWallet} disabled={walletLoading}>{walletLoading?'Loading…':'Refresh'}</button></div><div className="wallet-balance"><span>🪙</span><strong>{walletBalance.toLocaleString()}</strong><small>Guest coins</small></div>{walletError&&<p className="form-error">{walletError}</p>}<div className="sectionhead"><div><p className="eyebrow">GUEST ACTIVITY</p><h2>Transaction history</h2></div><span className="muted">{walletTransactions.length} recent</span></div>{walletTransactions.length?walletTransactions.map(t=><div className="wallet-transaction" key={t._id}><div><b>{t.amount>0?'+':''}{t.amount.toLocaleString()} coins</b><small>{t.description||t.type}</small><small>{new Date(t.createdAt).toLocaleString()}</small></div><strong>{Number(t.balanceAfter||0).toLocaleString()}</strong></div>):<p className="muted">No Guest coin transactions yet.</p>}<p className="muted">Guest coins are separate from normal user coins. Recharge is not enabled for Guest accounts.</p></div>}
 {token&&page==='Wallet'&&accountType!=='guest'&&<div className="wallet-panel"><div className="sectionhead"><div><p className="eyebrow">YOUR COMBINED WALLET</p><h2>Coin balance</h2></div><button className="secondary" onClick={loadWallet} disabled={walletLoading}>{walletLoading?'Loading…':'Refresh'}</button></div><div className="wallet-balance"><span>🪙</span><strong>{walletBalance.toLocaleString()}</strong><small>Coins</small></div><div className="wallet-balance"><span>💎</span><strong>{walletDiamondBalance.toLocaleString()}</strong><small>Diamonds</small></div>{walletError&&<p className="form-error">{walletError}</p>}<section className="verification-panel"><div className="eyebrow">DAILY REWARDS</div><h3>Daily coin reward</h3><p className="muted">Claim once per UTC day. Reward amounts and the 7-day streak bonus are configured by Admin.</p><div className="info-row"><span>Current streak</span><b>{dailyReward.streak} days</b></div><div className="info-row"><span>Today’s reward</span><b>{dailyReward.todayReward} coins</b></div><button type="button" className="primary full" disabled={dailyRewardBusy||dailyReward.claimedToday} onClick={claimDailyReward}>{dailyRewardBusy?'Claiming…':dailyReward.claimedToday?'Claimed today':'Claim daily coins'}</button>{dailyRewardNotice&&<p className="muted">{dailyRewardNotice}</p>}</section><div className="sectionhead"><div><p className="eyebrow">ACCOUNT ACTIVITY</p><h2>Transaction history</h2></div><span className="muted">{walletTransactions.length} recent</span></div>{walletTransactions.length?walletTransactions.map(t=><div className="wallet-transaction" key={t._id}><div><b>{t.amount>0?'+':''}{t.amount.toLocaleString()} coins</b><small>{t.reason||t.description||t.type||'Coin transaction'}</small><small>{new Date(t.createdAt).toLocaleString()}</small></div><strong>{Number(t.balanceAfter||0).toLocaleString()}</strong></div>):<p className="muted">No coin transactions yet.</p>}<section className="verification-panel"><div className="eyebrow">DIAMOND ACTIVITY</div><h3>Diamond transaction history</h3>{diamondTransactions.length?diamondTransactions.map(t=><div className="wallet-transaction" key={t.id}><div><b>{t.amount>0?'+':''}{t.amount.toLocaleString()} Diamonds</b><small>{t.reason}</small><small>{t.createdAt?new Date(t.createdAt).toLocaleString():'—'}</small></div><strong>{t.balanceAfter.toLocaleString()}</strong></div>):<p className="muted">No Diamond transactions yet.</p>}<p className="muted">Diamonds are a separate balance. Gift recipient conversion and settlement rules are not enabled yet.</p></section><p className="muted">Coin balance is separate from Diamonds. Coin recharge and rewards use the payment and reward services configured by Admin.</p><section className="verification-panel"><div className="eyebrow">BINANCE PAY · CRYPTO</div><h3>Recharge with Binance Pay</h3><p className="muted">Pay using the supported cryptocurrencies shown below. Coins are credited only after Discover verifies the final payment status with Binance Pay.</p>{paymentSettings?.binancePayEnabled?<><div className="info-row"><span>Exchange rate</span><b>{paymentSettings.binancePayCoinsPerUsdt.toLocaleString()} coins / USDT</b></div><div className="info-row"><span>Allowed amount</span><b>{paymentSettings.binancePayMinimumUsdt}–{paymentSettings.binancePayMaximumUsdt} USDT</b></div><div className="info-row"><span>Accepted payment assets</span><b>{paymentSettings.binancePaySupportedCurrencies.join(', ')}</b></div><form onSubmit={createBinancePayOrder}><label>Amount (USDT)</label><input type="number" min={paymentSettings.binancePayMinimumUsdt} max={paymentSettings.binancePayMaximumUsdt} step="0.01" required value={binanceAmount} onChange={e=>setBinanceAmount(e.target.value)}/>{binanceAmount&&Number(binanceAmount)>0&&<p className="muted">Estimated credit: {Math.floor(Number(binanceAmount)*paymentSettings.binancePayCoinsPerUsdt).toLocaleString()} Coins</p>}<button className="primary full" disabled={binanceBusy||!binanceAmount||Number(binanceAmount)<paymentSettings.binancePayMinimumUsdt||Number(binanceAmount)>paymentSettings.binancePayMaximumUsdt}>{binanceBusy?'Creating payment…':'Continue with Binance Pay'}</button></form></>:<p className="muted">Binance Pay is currently unavailable. Admin must enable it and configure merchant API credentials.</p>}{binanceNotice&&<p className="muted">{binanceNotice}</p>}<h3>Crypto recharge history</h3>{binanceOrders.length?binanceOrders.map(order=><div className="wallet-transaction crypto-order" key={order.id}><div><b>{order.amountUsdt} USDT · {order.status.toUpperCase()}</b><small>{order.coinsToCredit.toLocaleString()} Coins · {order.merchantTradeNo}</small><small>{order.createdAt?new Date(order.createdAt).toLocaleString():'—'}</small></div><div>{order.status==='pending'&&<><a className="text-button" href={order.checkoutUrl} target="_blank" rel="noreferrer">Open checkout</a><button className="secondary" disabled={binanceBusy} onClick={()=>refreshBinancePayOrder(order)}>Check payment</button></>}{order.status==='paid'&&<strong>Credited</strong>}</div></div>):<p className="muted">No Binance Pay orders yet.</p>}</section><section className="verification-panel"><div className="eyebrow">MANUAL BDT RECHARGE</div><h3>Recharge Coins</h3>{paymentSettings?<>{paymentSettings.instructions&&<p className="muted">{paymentSettings.instructions}</p>}<div className="info-row"><span>Conversion</span><b>{paymentSettings.coinsPerBdt} coins / BDT</b></div><div className="info-row"><span>Allowed amount</span><b>৳{paymentSettings.minimumBdt.toLocaleString()}–৳{paymentSettings.maximumBdt.toLocaleString()}</b></div>{paymentSettings.manualBdtEnabled?<form onSubmit={submitRecharge}><label>Amount (BDT)</label><input type="number" min={paymentSettings.minimumBdt} max={paymentSettings.maximumBdt} step="1" required value={rechargeAmount} onChange={e=>setRechargeAmount(e.target.value)}/>{rechargeAmount&&Number(rechargeAmount)>0&&<p className="muted">Estimated credit after Admin approval: {Math.floor(Number(rechargeAmount)*paymentSettings.coinsPerBdt).toLocaleString()} Coins</p>}<label>Payment method</label><select value={rechargeMethod} onChange={e=>setRechargeMethod(e.target.value)}>{paymentSettings.methods.map(m=><option key={m} value={m}>{m==='bkash'?'bKash':m==='nagad'?'Nagad':'Bank transfer'}</option>)}</select><label>Sender account / number</label><input required minLength={4} maxLength={100} value={rechargeSender} onChange={e=>setRechargeSender(e.target.value)}/><label>Transaction reference / ID</label><input required minLength={6} maxLength={100} value={rechargeReference} onChange={e=>setRechargeReference(e.target.value)}/><button className="primary full" disabled={rechargeBusy||!rechargeAmount||Number(rechargeAmount)<paymentSettings.minimumBdt||Number(rechargeAmount)>paymentSettings.maximumBdt}>{rechargeBusy?'Submitting…':'Submit recharge for review'}</button></form>:<p className="muted">Manual BDT recharge is currently disabled by Admin.</p>}</>:<p className="muted">Loading payment settings…</p>}{rechargeNotice&&<p className="muted">{rechargeNotice}</p>}<h3>Recharge history</h3>{rechargeRequests.map(r=><div className="wallet-transaction" key={r.id}><div><b>৳{r.amountBdt.toLocaleString()} · {r.status}</b><small>{r.method} · {r.transactionReference}</small><small>{r.coinsCredited.toLocaleString()} coins credited</small><small>{r.createdAt?new Date(r.createdAt).toLocaleString():'—'}</small>{r.reviewNote&&<small>{r.reviewNote}</small>}</div></div>)}{!rechargeRequests.length&&<p className="muted">No recharge requests yet.</p>}</section><section className="verification-panel"><div className="eyebrow">COIN WITHDRAWAL</div><h3>Request a withdrawal</h3>{withdrawalEligibility?<><p className="muted">Withdrawals are subject to Admin-configured eligibility, limits and manual review. Your requested coins are reserved until the request is decided.</p><div className="info-row"><span>Allowed range</span><b>{Number(withdrawalEligibility.settings.minimumCoins||0).toLocaleString()}–{Number(withdrawalEligibility.settings.maximumCoins||0).toLocaleString()} coins</b></div><div className="info-row"><span>Processing fee</span><b>{withdrawalEligibility.settings.feePercent}%</b></div>{withdrawalEligibility.checks.map(check=><div className="info-row" key={check.key}><span>{check.label}</span><b>{check.passed?'✓ Met':'Not met'}</b></div>)}{withdrawalEligibility.eligible?<form onSubmit={submitWithdrawal}><label>Coin amount</label><input type="number" min={withdrawalEligibility.settings.minimumCoins} max={Math.min(withdrawalEligibility.settings.maximumCoins,withdrawalEligibility.balance)} step="1" required value={withdrawalAmount} onChange={e=>setWithdrawalAmount(e.target.value)} placeholder="Enter coins to withdraw"/><label>Payout method</label><select value={withdrawalMethod} onChange={e=>setWithdrawalMethod(e.target.value)}><option value="bkash">bKash</option><option value="nagad">Nagad</option><option value="bank">Bank transfer</option><option value="other">Other</option></select><label>Payout account details</label><input required minLength={4} maxLength={100} value={withdrawalAccount} onChange={e=>setWithdrawalAccount(e.target.value)} placeholder="Account number / payout details"/><button className="primary full" disabled={withdrawalBusy||!withdrawalAmount||Number(withdrawalAmount)<withdrawalEligibility.settings.minimumCoins||Number(withdrawalAmount)>withdrawalEligibility.balance}>{withdrawalBusy?'Submitting…':'Submit withdrawal request'}</button></form>:<p className="muted">You do not currently meet all withdrawal requirements.</p>}</>:<p className="muted">Loading withdrawal eligibility…</p>}{withdrawalNotice&&<p className="muted">{withdrawalNotice}</p>}<h3>Your withdrawal history</h3>{withdrawalRequests.map(w=><div className="wallet-transaction" key={w.id}><div><b>{w.amount.toLocaleString()} coins · {w.status}</b><small>{w.payoutMethod} · net {w.netCoins.toLocaleString()} · fee {w.feeCoins.toLocaleString()}</small><small>{w.createdAt?new Date(w.createdAt).toLocaleString():'—'}</small>{w.reviewNote&&<small>{w.reviewNote}</small>}</div></div>)}{!withdrawalRequests.length&&<p className="muted">No withdrawal requests yet.</p>}</section></div>}
 </section></main>;
}