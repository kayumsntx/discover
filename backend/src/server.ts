import 'dotenv/config';
import express,{Request,Response,NextFunction} from 'express';
import multer from 'multer';
import {mkdirSync} from 'node:fs';
import {unlink} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
import {createServer} from 'node:http';
import {WebSocketServer,WebSocket} from 'ws';
import cors from 'cors';
import adminRouter,{setAdminUserDeletionHook,getGuestSettings,getRewardSettings,getWithdrawalSettings,getPlatformSettings,getPaymentSettings} from './admin.js';
import {encryptPayoutAccount,decryptPayoutAccount,payoutEncryptionConfigured} from './secure.js';
import createFeatureRouter,{recordProfileVisit} from './features.js';
import mongoose,{Schema,Types} from 'mongoose';
import {randomBytes,randomInt,scrypt as scryptCallback,timingSafeEqual,createHash,createHmac,verify as verifySignature} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(scryptCallback);
const app=express();
const uploadDir=process.env.DISCOVER_UPLOAD_DIR||'/srv/acis-data/discover/uploads';
mkdirSync(uploadDir,{recursive:true});
const verificationDir=resolve(process.env.DISCOVER_VERIFICATION_DIR||'/srv/acis-data/discover/verification-private');
mkdirSync(verificationDir,{recursive:true});
const verificationUpload=multer({
  storage:multer.diskStorage({
    destination:(_req,_file,cb)=>cb(null,verificationDir),
    filename:(_req,file,cb)=>{
      const extensions:Record<string,string>={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'};
      cb(null,randomBytes(24).toString('hex')+(extensions[file.mimetype]||extname(file.originalname).toLowerCase()));
    }
  }),
  limits:{fileSize:5*1024*1024,files:2},
  fileFilter:(_req,file,cb)=>{
    if(['image/jpeg','image/png','image/webp'].includes(file.mimetype))cb(null,true);
    else cb(new Error('Only JPG, PNG and WebP verification photos are allowed'));
  }
});
const upload=multer({
  storage:multer.diskStorage({
    destination:(_req,_file,cb)=>cb(null,uploadDir),
    filename:(_req,file,cb)=>{
      const extensions:Record<string,string>={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'};
      cb(null,randomBytes(16).toString('hex')+(extensions[file.mimetype]||extname(file.originalname).toLowerCase()));
    }
  }),
  limits:{fileSize:5*1024*1024},
  fileFilter:(_req,file,cb)=>{
    if(['image/jpeg','image/png','image/webp'].includes(file.mimetype)) cb(null,true);
    else cb(new Error('Only JPG, PNG and WebP images are allowed'));
  }
});
app.use('/api/uploads',express.static(uploadDir,{maxAge:'7d',immutable:true}));
app.use(cors());
app.use(express.json({limit:'1mb',verify:(req:any,_res,buffer)=>{req.rawBody=buffer.toString('utf8');}}));
app.use('/api/admin',adminRouter);
const UserSchema=new Schema({email:{type:String,unique:true,sparse:true,lowercase:true,trim:true},phone:{type:String,unique:true,sparse:true,trim:true},passwordHash:{type:String,required:false},accountType:{type:String,enum:['user','guest','staff','admin'],default:'user',index:true},profile:{displayName:{type:String,default:''},avatarUrl:{type:String,default:''},gender:{type:String,enum:['male','female','other'],default:'other'},country:{type:String,default:''},language:{type:String,default:''},bio:{type:String,default:''},audioCallRate:{type:Number,default:10,min:0,max:10000},videoCallRate:{type:Number,default:25,min:0,max:10000},birthday:{type:Date,default:null},level:{type:String,default:'Lv1'},isComplete:{type:Boolean,default:false}},verification:{status:{type:String,enum:['unverified','pending','verified','rejected'],default:'unverified',index:true},ordinaryPhotoPath:{type:String,default:''},livePhotoPath:{type:String,default:''},submittedAt:{type:Date,default:null},reviewedAt:{type:Date,default:null},reviewedBy:{type:String,default:''},reviewNote:{type:String,default:''}},contactVerification:{emailVerified:{type:Boolean,default:false},phoneVerified:{type:Boolean,default:false},firstRewardClaimed:{type:Boolean,default:false}},referralCode:{type:String,unique:true,sparse:true,uppercase:true,trim:true,index:true},referredBy:{type:Schema.Types.ObjectId,default:null,index:true},referredByAgent:{type:Schema.Types.ObjectId,default:null,index:true},referralCount:{type:Number,default:0,min:0},isActive:{type:Boolean,default:true},banUntil:{type:Date,default:null},banReason:{type:String,default:''},guestExpiresAt:{type:Date,default:null,index:true},coinBalance:{type:Number,default:0},diamondBalance:{type:Number,default:0},diamondAppliedOps:{type:Schema.Types.Mixed,default:{}},coinAppliedOps:{type:Schema.Types.Mixed,default:{}}},{timestamps:true});

const Agent=mongoose.models.DiscoverAgent||mongoose.model('DiscoverAgent',new Schema({userId:{type:Schema.Types.ObjectId,required:true,unique:true,index:true},status:{type:String,default:'pending',index:true},code:{type:String,unique:true,sparse:true},commissionRate:{type:Number,default:10},referralCount:{type:Number,default:0},commissionBalance:{type:Number,default:0}},{timestamps:true,collection:'discoveragents',strict:false}));
const SessionSchema=new Schema({userId:{type:Schema.Types.ObjectId,required:true,index:true},tokenHash:{type:String,required:true,unique:true},expiresAt:{type:Date,required:true,expires:0}},{timestamps:true});
const User=mongoose.model('User',UserSchema);
const publicUserFilter=():any=>({$or:[{accountType:'user'},{accountType:{$exists:false}}]});
const Session=mongoose.model('Session',SessionSchema);
const GuestUsageSchema=new Schema({
  userId:{type:Schema.Types.ObjectId,required:true,index:true},
  dayKey:{type:String,required:true},
  requestMinuteKey:{type:String,default:''},requestsThisMinute:{type:Number,default:0},
  profilesViewed:{type:Number,default:0},
  messageMinuteKey:{type:String,default:''},messagesThisMinute:{type:Number,default:0},
  messagesToday:{type:Number,default:0},
  expiresAt:{type:Date,default:()=>new Date(Date.now()+60*24*60*60*1000),expires:0}
},{timestamps:true,collection:'discoverguestusage'});
GuestUsageSchema.index({userId:1,dayKey:1},{unique:true});
const GuestUsage=mongoose.models.DiscoverGuestUsage||mongoose.model('DiscoverGuestUsage',GuestUsageSchema);
const dayKeyNow=()=>new Date().toISOString().slice(0,10);
const minuteKeyNow=()=>String(Math.floor(Date.now()/60000));
const guestCreationWindows=new Map<string,{minute:string;count:number}>();
function consumeGuestCreation(req:Request,limit:number){
  if(limit<=0)return false;
  const raw=String(req.headers['cf-connecting-ip']||req.ip||req.socket.remoteAddress||'unknown');
  const key=createHash('sha256').update(raw).digest('hex');
  const minute=minuteKeyNow();
  const current=guestCreationWindows.get(key);
  if(!current||current.minute!==minute){guestCreationWindows.set(key,{minute,count:1});return true;}
  if(current.count>=limit)return false;
  current.count++;return true;
}
setInterval(()=>{const minute=minuteKeyNow();for(const [key,value] of guestCreationWindows)if(value.minute!==minute)guestCreationWindows.delete(key);},120000).unref();
async function ensureGuestUsage(userId:Types.ObjectId){
  try{return await GuestUsage.findOneAndUpdate({userId,dayKey:dayKeyNow()},{$setOnInsert:{userId,dayKey:dayKeyNow()}},{new:true,upsert:true,setDefaultsOnInsert:true});}
  catch(error:any){if(error?.code===11000)return GuestUsage.findOne({userId,dayKey:dayKeyNow()});throw error;}
}
async function consumeGuestRequest(userId:Types.ObjectId,limit:number){
  if(limit<=0)return false;
  await ensureGuestUsage(userId);
  const minute=minuteKeyNow();
  const result:any=await GuestUsage.findOneAndUpdate(
    {userId,dayKey:dayKeyNow(),$expr:{$lt:[{$cond:[{$eq:['$requestMinuteKey',minute]},{$ifNull:['$requestsThisMinute',0]},0]},limit]}},
    [{$set:{requestMinuteKey:minute,requestsThisMinute:{$cond:[{$eq:['$requestMinuteKey',minute]},{$add:[{$ifNull:['$requestsThisMinute',0]},1]},1]}}}],
    {new:true,updatePipeline:true}
  ).lean();
  return !!result;
}
async function consumeGuestProfiles(userId:Types.ObjectId,amount:number,limit:number){
  if(amount<=0)return true;
  if(limit<=0)return false;
  await ensureGuestUsage(userId);
  const result=await GuestUsage.findOneAndUpdate(
    {userId,dayKey:dayKeyNow(),profilesViewed:{$lte:limit-amount}},
    {$inc:{profilesViewed:amount}},
    {new:true}
  );
  return !!result;
}
async function consumeGuestMessage(userId:Types.ObjectId,minuteLimit:number,dayLimit:number){
  if(minuteLimit<=0||dayLimit<=0)return false;
  await ensureGuestUsage(userId);
  const minute=minuteKeyNow();
  const result:any=await GuestUsage.findOneAndUpdate(
    {userId,dayKey:dayKeyNow(),$expr:{$and:[
      {$lt:[{$ifNull:['$messagesToday',0]},dayLimit]},
      {$lt:[{$cond:[{$eq:['$messageMinuteKey',minute]},{$ifNull:['$messagesThisMinute',0]},0]},minuteLimit]}
    ]}},
    [{$set:{
      messagesToday:{$add:[{$ifNull:['$messagesToday',0]},1]},
      messageMinuteKey:minute,
      messagesThisMinute:{$cond:[{$eq:['$messageMinuteKey',minute]},{$add:[{$ifNull:['$messagesThisMinute',0]},1]},1]}
    }}],
    {new:true,updatePipeline:true}
  ).lean();
  return !!result;
}
function guestPermission(permission:string){
  return async(req:AuthedRequest,res:Response,next:NextFunction)=>{
    if(req.accountType!=='guest')return next();
    try{
      const settings:any=await getGuestSettings();
      if(!settings?.guestEnabled||settings?.permissions?.[permission]!==true)
        return res.status(403).json({error:'This Guest capability is disabled by the Super Admin',permission});
      next();
    }catch(error){console.error('[GUEST REQUEST LIMIT ERROR]',error);return res.status(500).json({error:'Could not validate Guest usage'});}
  };
}

const CoinTransactionSchema=new Schema({
  userId:{type:Schema.Types.ObjectId,required:true,index:true},
  amount:{type:Number,required:true},balanceAfter:{type:Number,default:null},
  type:{type:String,enum:['admin_adjustment','gift_sent','referral_reward','otp_reward','daily_reward','withdrawal_hold','withdrawal_refund','recharge','call_charge'],required:true},
  reason:{type:String,required:true,maxlength:500},source:{type:String,required:true},
  actorType:{type:String,enum:['admin','staff','system'],required:true},actorId:{type:String,required:true},
  idempotencyKey:{type:String,required:true},
  status:{type:String,enum:['pending','completed','rejected'],default:'pending',required:true}
},{timestamps:true});
CoinTransactionSchema.index({userId:1,idempotencyKey:1},{unique:true});
const CoinTransaction=mongoose.models.DiscoverCoinTransaction||mongoose.model('DiscoverCoinTransaction',CoinTransactionSchema);
const BinancePayOrderSchema=new Schema({
 userId:{type:Schema.Types.ObjectId,required:true,index:true},
 merchantTradeNo:{type:String,required:true,unique:true,index:true},
 idempotencyKey:{type:String,required:true},
 amountUsdt:{type:Number,required:true,min:0.01},
 coinsToCredit:{type:Number,required:true,min:1},
 currency:{type:String,default:'USDT'},
 status:{type:String,enum:['creating','pending','paid','closed','failed'],default:'creating',index:true},
 prepayId:{type:String,default:'',index:true},
 checkoutUrl:{type:String,default:''},
 qrContent:{type:String,default:''},
 qrcodeLink:{type:String,default:''},
 expiresAt:{type:Date,default:null},
 transactionId:{type:String,default:''},
 paidAt:{type:Date,default:null}
},{timestamps:true,collection:'discoverbinancepayorders'});
BinancePayOrderSchema.index({userId:1,idempotencyKey:1},{unique:true});

const BinancePayOrder=mongoose.models.DiscoverBinancePayOrder||mongoose.model('DiscoverBinancePayOrder',BinancePayOrderSchema);

const CallSessionSchema=new Schema({
 callerId:{type:Schema.Types.ObjectId,required:true,index:true},recipientId:{type:Schema.Types.ObjectId,required:true,index:true},
 kind:{type:String,enum:['audio','video'],required:true},status:{type:String,enum:['ringing','active','rejected','cancelled','ended','expired'],default:'ringing',index:true},
 ratePerMinute:{type:Number,required:true,min:0,max:10000},startedAt:{type:Date,default:null},endedAt:{type:Date,default:null},
 billedMinutes:{type:Number,default:0,min:0},chargedCoins:{type:Number,default:0,min:0},endReason:{type:String,default:''}
},{timestamps:true,collection:'discovercalls'});
CallSessionSchema.index({callerId:1,status:1});CallSessionSchema.index({recipientId:1,status:1});
const CallSession=mongoose.models.DiscoverCallSession||mongoose.model('DiscoverCallSession',CallSessionSchema);




const DiamondTransactionSchema=new Schema({userId:{type:Schema.Types.ObjectId,required:true,index:true},amount:{type:Number,required:true},balanceAfter:{type:Number,required:true},type:{type:String,enum:['admin_adjustment','gift_earning'],required:true},reason:{type:String,required:true,maxlength:500},idempotencyKey:{type:String,required:true},actorType:{type:String,required:true},actorId:{type:String,required:true},status:{type:String,enum:['pending','completed','rejected'],default:'pending'}},{timestamps:true,collection:'discoverdiamondtransactions'});
DiamondTransactionSchema.index({userId:1,idempotencyKey:1},{unique:true});
const DiamondTransaction=mongoose.models.DiscoverDiamondTransaction||mongoose.model('DiscoverDiamondTransaction',DiamondTransactionSchema);

const RechargeRequest=mongoose.models.DiscoverRechargeRequest||mongoose.model('DiscoverRechargeRequest',new Schema({userId:{type:Schema.Types.ObjectId,required:true},method:{type:String,required:true},amountBdt:{type:Number,required:true},coinsCredited:{type:Number,default:0},senderAccountEncrypted:{type:String,required:true},transactionReferenceEncrypted:{type:String,required:true},status:{type:String,default:'pending'},reviewNote:{type:String,default:''},reviewedBy:{type:String,default:''},reviewedAt:{type:Date,default:null},idempotencyKey:{type:String,required:true}},{timestamps:true,collection:'discoverrechargerequests',strict:false}));
const WithdrawalSchema=new Schema({userId:{type:Schema.Types.ObjectId,required:true,index:true},amount:{type:Number,required:true},feeCoins:{type:Number,required:true},netCoins:{type:Number,required:true},payoutMethod:{type:String,required:true},payoutAccountEncrypted:{type:String,required:true},status:{type:String,enum:['pending','approved','rejected','paid'],default:'pending',index:true},reviewNote:{type:String,default:''},reviewedBy:{type:String,default:''},reviewedAt:{type:Date,default:null},idempotencyKey:{type:String,required:true}},{timestamps:true,collection:'discoverwithdrawals'});
WithdrawalSchema.index({userId:1,idempotencyKey:1},{unique:true});
const Withdrawal=mongoose.models.DiscoverWithdrawal||mongoose.model('DiscoverWithdrawal',WithdrawalSchema);
const DailyRewardClaimSchema=new Schema({userId:{type:Schema.Types.ObjectId,required:true,index:true},dayKey:{type:String,required:true},streak:{type:Number,required:true,min:1},rewardCoins:{type:Number,required:true,min:1}},{timestamps:true,collection:'discoverdailyrewardclaims'});
DailyRewardClaimSchema.index({userId:1,dayKey:1},{unique:true});
DailyRewardClaimSchema.index({userId:1,dayKey:-1});
const DailyRewardClaim=mongoose.models.DiscoverDailyRewardClaim||mongoose.model('DiscoverDailyRewardClaim',DailyRewardClaimSchema);
function utcDayKey(date=new Date()){return date.toISOString().slice(0,10);}
function previousUtcDayKey(){return utcDayKey(new Date(Date.now()-86400000));}
const OtpChallengeSchema=new Schema({
  userId:{type:Schema.Types.ObjectId,required:true,index:true},
  channel:{type:String,enum:['email','phone'],required:true},
  destination:{type:String,required:true},
  codeHash:{type:String,required:true},
  attempts:{type:Number,default:0},
  expiresAt:{type:Date,required:true,expires:0},
  consumedAt:{type:Date,default:null}
},{timestamps:true,collection:'discoverotpchallenges'});
OtpChallengeSchema.index({userId:1,channel:1,createdAt:-1});
const OtpChallenge=mongoose.models.DiscoverOtpChallenge||mongoose.model('DiscoverOtpChallenge',OtpChallengeSchema);

app.use('/api/features',createFeatureRouter(auth,guestPermission));
type AuthedRequest=Request&{userId?:Types.ObjectId;accountType?:string;sessionExpiresAt?:Date;sessionId?:string};
const tokenHash=(token:string)=>createHash('sha256').update(token).digest('hex');
async function hashPassword(password:string){const salt=randomBytes(16).toString('hex');const key=await scrypt(password,salt,64) as Buffer;return salt+':'+key.toString('hex');}
async function verifyPassword(password:string,stored:string){const [salt,keyHex]=stored.split(':');if(!salt||!keyHex)return false;const actual=await scrypt(password,salt,64) as Buffer;const expected=Buffer.from(keyHex,'hex');return actual.length===expected.length&&timingSafeEqual(actual,expected);}
async function issueSession(userId:Types.ObjectId,durationMs=30*24*60*60*1000){const token=randomBytes(32).toString('hex');await Session.create({userId,tokenHash:tokenHash(token),expiresAt:new Date(Date.now()+durationMs)});return token;}
async function auth(req:AuthedRequest,res:Response,next:NextFunction){try{const value=req.headers.authorization||'';const token=value.startsWith('Bearer ')?value.slice(7):'';if(!token)return res.status(401).json({error:'Sign in required'});const session=await Session.findOne({tokenHash:tokenHash(token),expiresAt:{$gt:new Date()}});if(!session)return res.status(401).json({error:'Session expired'});const account=await User.findById(session.userId).select('isActive banUntil accountType');if(!account)return res.status(401).json({error:'Account not found'});const accountType=String(account.accountType||'user');if(accountType==='guest'){const settings:any=await getGuestSettings();if(!settings?.guestEnabled)return res.status(403).json({error:'Guest access is currently disabled'});if(!await consumeGuestRequest(session.userId,Number(settings.maxRequestsPerMinute)||0))return res.status(429).json({error:'Guest request limit reached. Try again shortly.'});}else if(accountType!=='user'){return res.status(403).json({error:'This account cannot use the user app'});}if(!account.isActive){if(account.banUntil&&account.banUntil<=new Date()){await User.updateOne({_id:account._id},{$set:{isActive:true,banUntil:null,banReason:''}});}else{return res.status(403).json({error:'This account is suspended'});}}const platform:any=await getPlatformSettings();const path=String(req.originalUrl||req.path).split('?')[0];if(platform.maintenanceMode&&!['/api/auth/logout','/api/auth/me','/api/platform/config'].includes(path))return res.status(503).json({error:platform.maintenanceMessage||'Discover is under maintenance'});if(!platform.discoverEnabled&&(/^\/api\/discover\//.test(path)||/^\/api\/profiles\//.test(path)||path.startsWith('/api/users/by-public-id')))return res.status(503).json({error:'Discover is currently disabled by Admin'});if(!platform.randomsEnabled&&path.startsWith('/api/randoms/'))return res.status(503).json({error:'Randoms is currently disabled by Admin'});if(!platform.chatEnabled&&path.startsWith('/api/chat/'))return res.status(503).json({error:'Chat is currently disabled by Admin'});if(!platform.walletEnabled&&(/^\/api\/wallet/.test(path)||path.startsWith('/api/rewards/')||path.startsWith('/api/withdrawals')||path.startsWith('/api/payments/')||path.startsWith('/api/features/gifts')))return res.status(503).json({error:'Wallet and gifts are currently disabled by Admin'});if(!platform.supportEnabled&&path.startsWith('/api/features/support/'))return res.status(503).json({error:'Customer Support is currently disabled by Admin'});if(!platform.liveEnabled&&path.startsWith('/api/live/'))return res.status(503).json({error:'Live is currently disabled by Admin'});req.userId=session.userId;req.accountType=accountType;req.sessionExpiresAt=session.expiresAt;req.sessionId=String(session._id);next();}catch{return res.status(500).json({error:'Authentication failed'});}}

const DiscoverFollow=mongoose.models.DiscoverFollow||mongoose.model('DiscoverFollow',new Schema({followerId:Schema.Types.ObjectId,followingId:Schema.Types.ObjectId},{collection:'discoverfollows',strict:false}));
const DiscoverBlock=mongoose.models.DiscoverBlock||mongoose.model('DiscoverBlock',new Schema({blockerId:Schema.Types.ObjectId,blockedId:Schema.Types.ObjectId},{collection:'discoverblocks',strict:false}));
async function canViewProfile(viewerId:any,target:any){
 const viewer=String(viewerId),owner=String(target._id);
 if(viewer===owner)return true;
 const blocked=await DiscoverBlock.exists({$or:[{blockerId:viewer,blockedId:owner},{blockerId:owner,blockedId:viewer}]});
 if(blocked)return false;
 const visibility=target.profile?.visibility||'public';
 if(visibility==='private')return false;
 if(visibility==='followers')return !!(await DiscoverFollow.exists({followerId:viewer,followingId:owner}));
 return true;
}
function publicUserId(user:any){return 'DC'+String(user._id).replace(/[^a-f0-9]/gi,'').toUpperCase();}
function publicProfile(user:any){return {id:String(user._id),userId:publicUserId(user),displayName:user.profile.displayName,avatarUrl:user.profile.avatarUrl,accountKind:user.accountKind||'human',gender:user.profile.gender||'other',country:user.profile.country,language:user.profile.language,bio:user.profile.bio,audioCallRate:Number(user.profile.audioCallRate??10),videoCallRate:Number(user.profile.videoCallRate??25),level:user.profile.level,referralCode:user.referralCode||'',referralCount:Number(user.referralCount||0),verified:user.verification?.status==='verified',verificationStatus:user.verification?.status||'unverified',isOnline:false,isLive:false};}
const databaseState=()=>{const states:Record<number,string>={0:'disconnected',1:'connected',2:'connecting',3:'disconnecting'};return states[mongoose.connection.readyState]||'unknown';};
app.get('/api/health/live',(_req,res)=>res.json({status:'alive',service:'discover-api'}));
app.get('/api/health/ready',(_req,res)=>{
 const ready=mongoose.connection.readyState===1;
 return res.status(ready?200:503).json({status:ready?'ready':'not-ready',service:'discover-api',database:databaseState(),uptimeSeconds:Math.floor(process.uptime())});
});
app.get('/api/health',(_req,res)=>{
 const ready=mongoose.connection.readyState===1;
 return res.status(ready?200:503).json({status:ready?'ok':'degraded',service:'discover-api',database:databaseState(),uptimeSeconds:Math.floor(process.uptime())});
});
app.get('/api/platform/config',async(_req,res)=>{const settings:any=await getPlatformSettings();return res.json({config:{discoverEnabled:settings.discoverEnabled,randomsEnabled:settings.randomsEnabled,chatEnabled:settings.chatEnabled,walletEnabled:settings.walletEnabled,liveEnabled:settings.liveEnabled,supportEnabled:settings.supportEnabled,maintenanceMode:settings.maintenanceMode,maintenanceMessage:settings.maintenanceMessage}});});
app.post('/api/auth/guest',async(req,res)=>{try{const settings:any=await getGuestSettings();if(!settings?.guestEnabled)return res.status(403).json({error:'Guest access is currently disabled'});if(!consumeGuestCreation(req,Number(settings.maxRequestsPerMinute)||0))return res.status(429).json({error:'Guest creation rate limit reached. Try again shortly.'});const durationMinutes=Math.max(5,Math.min(10080,Number(settings.sessionDurationMinutes)||60));const guestName='Guest-'+randomBytes(3).toString('hex').toUpperCase();const user=await User.create({accountType:'guest',isActive:true,guestExpiresAt:new Date(Date.now()+durationMinutes*60*1000),coinBalance:0,profile:{displayName:guestName,isComplete:false}});const durationMs=durationMinutes*60*1000;const token=await issueSession(user._id,durationMs);const expiresAt=new Date(Date.now()+durationMs);return res.status(201).json({token,user:publicProfile(user),accountType:'guest',guest:{permissions:settings.permissions||{},upgradeEnabled:settings.upgradeEnabled===true,expiresAt}});}catch(error){console.error('[GUEST CREATE ERROR]',error);return res.status(500).json({error:'Could not create guest session'});}});
app.post('/api/auth/guest/upgrade',auth,async(req:AuthedRequest,res)=>{
  try{
    if(req.accountType!=='guest')return res.status(400).json({error:'Only Guest accounts can use this upgrade endpoint'});
    const settings:any=await getGuestSettings();
    if(!settings?.guestEnabled||settings?.upgradeEnabled!==true)return res.status(403).json({error:'Guest account upgrade is disabled by the Super Admin'});
    const email=String(req.body.email||'').trim().toLowerCase();
    const phone=String(req.body.phone||'').trim();
    const password=String(req.body.password||'');
    if(!email&&!phone)return res.status(400).json({error:'Provide an email or phone number'});
    if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:'Enter a valid email address'});
    if(phone&&(phone.length<6||phone.length>25))return res.status(400).json({error:'Enter a valid phone number'});
    if(password.length<8||password.length>200)return res.status(400).json({error:'Password must be 8–200 characters'});
    const exists=await User.findOne({$or:[...(email?[{email}]:[]),...(phone?[{phone}]:[])]}).select('_id');
    if(exists)return res.status(409).json({error:'An account already uses this email or phone'});
    const user=await User.findOneAndUpdate({_id:req.userId,accountType:'guest'},{$set:{accountType:'user',email:email||undefined,phone:phone||undefined,passwordHash:await hashPassword(password),guestExpiresAt:null}},{new:true});
    if(!user)return res.status(409).json({error:'Guest account could not be upgraded'});
    await Session.deleteMany({userId:req.userId});
    await GuestUsage.deleteMany({userId:req.userId});
    const token=await issueSession(user._id);
    return res.json({ok:true,token,user:publicProfile(user),accountType:'user'});
  }catch(error:any){
    if(error?.code===11000)return res.status(409).json({error:'An account already uses this email or phone'});
    console.error('[GUEST UPGRADE ERROR]',error);
    return res.status(500).json({error:'Could not upgrade Guest account'});
  }
});
function referralAge(birthday:Date){const now=new Date();let age=now.getFullYear()-birthday.getFullYear();if(now.getMonth()<birthday.getMonth()||(now.getMonth()===birthday.getMonth()&&now.getDate()<birthday.getDate()))age--;return age;}
function newReferralCode(){return randomBytes(5).toString('hex').toUpperCase();}
async function awardReferralCoins(userId:Types.ObjectId,idempotencyKey:string,reason:string,amount:number){
  const existing=await CoinTransaction.findOne({userId,idempotencyKey}).lean();
  if(existing?.status==='completed')return;
  if(!existing)await CoinTransaction.create({userId,amount,balanceAfter:null,type:'referral_reward',reason,source:'referral',actorType:'system',actorId:'system',idempotencyKey,status:'pending'});
  const marker='coinAppliedOps.'+idempotencyKey;
  const updated:any=await User.findOneAndUpdate({_id:userId,[marker]:{$ne:true}},{$inc:{coinBalance:amount},$set:{[marker]:true}},{new:true}).select('coinBalance').lean();
  if(updated)await CoinTransaction.updateOne({userId,idempotencyKey},{$set:{balanceAfter:Number(updated.coinBalance||0),status:'completed'}});
  else{
    const current:any=await User.findById(userId).select('coinBalance').lean();
    await CoinTransaction.updateOne({userId,idempotencyKey},{$set:{balanceAfter:Number(current?.coinBalance||0),status:'completed'}});
  }
}
app.post('/api/auth/register',async(req,res)=>{
  try{
    const displayName=String(req.body.name||'').trim();
    const email=String(req.body.email||'').trim().toLowerCase();
    const phone=String(req.body.phone||'').trim();
    const password=String(req.body.password||'');
    const birthdayValue=String(req.body.birthday||'').trim();
    const referralCode=String(req.body.referralCode||'').trim().toUpperCase();
    if(displayName.length<2||displayName.length>50)return res.status(400).json({error:'Name must be 2–50 characters'});
    if(!email&&!phone)return res.status(400).json({error:'Email or phone is required'});
    if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:'Enter a valid email address'});
    if(phone&&(phone.length<6||phone.length>25))return res.status(400).json({error:'Enter a valid phone number'});
    if(password.length<8||password.length>200)return res.status(400).json({error:'Password must be 8–200 characters'});
    if(!/^\d{4}-\d{2}-\d{2}$/.test(birthdayValue))return res.status(400).json({error:'Enter your birthday'});
    const birthday=new Date(birthdayValue+'T00:00:00.000Z');
    if(Number.isNaN(birthday.getTime())||birthday.toISOString().slice(0,10)!==birthdayValue)return res.status(400).json({error:'Enter a valid birthday'});
    if(referralAge(birthday)<18)return res.status(403).json({error:'You must be at least 18 years old to join Discover'});
    const exists=await User.findOne({$or:[...(email?[{email}]:[]),...(phone?[{phone}]:[])]}).select('_id');
    if(exists)return res.status(409).json({error:'Account already exists'});
    let referrer:any=null,agentReferrer:any=null;
    if(referralCode){
      if(!/^[A-Z0-9]{8,16}$/.test(referralCode))return res.status(400).json({error:'Enter a valid referral code'});
      referrer=await User.findOne({referralCode,accountType:'user',isActive:true}).select('_id referralCode');
      if(!referrer)agentReferrer=await Agent.findOne({code:referralCode,status:'approved'}).select('_id code');
      if(!referrer&&!agentReferrer)return res.status(404).json({error:'Referral code was not found or is unavailable'});
    }
    const rewardSettings:any=await getRewardSettings();
    const referralBonus=Math.max(0,Math.min(100000,Number(rewardSettings.referralSignupBonusCoins)||0));
    let ownReferralCode=newReferralCode();
    for(let attempt=0;attempt<3&&await User.exists({referralCode:ownReferralCode});attempt++)ownReferralCode=newReferralCode();
    const user=await User.create({email:email||undefined,phone:phone||undefined,passwordHash:await hashPassword(password),accountType:'user',referralCode:ownReferralCode,referredBy:referrer?referrer._id:null,referredByAgent:agentReferrer?agentReferrer._id:null,coinBalance:(referrer||agentReferrer)?referralBonus:0,coinAppliedOps:(referrer||agentReferrer)?{'referral_signup_bonus':true}:{},profile:{displayName,birthday,isComplete:false}});
    if(agentReferrer)await Agent.updateOne({_id:agentReferrer._id},{$inc:{referralCount:1}});
    if(agentReferrer&&referralBonus>0)await CoinTransaction.create({userId:user._id,amount:referralBonus,balanceAfter:referralBonus,type:'referral_reward',reason:'Agent referral signup reward',source:'agent_referral',actorType:'system',actorId:'system',idempotencyKey:'referral_signup_bonus',status:'completed'});
    if(referrer){
      await CoinTransaction.create({userId:user._id,amount:referralBonus,balanceAfter:referralBonus,type:'referral_reward',reason:'Welcome referral reward',source:'referral',actorType:'system',actorId:'system',idempotencyKey:'referral_signup_bonus',status:'completed'});
      await User.updateOne({_id:referrer._id},{$inc:{referralCount:1}});
      await awardReferralCoins(referrer._id,'referral-'+String(user._id),'Referral signup reward',referralBonus);
    }
    const token=await issueSession(user._id);
    return res.status(201).json({token,user:publicProfile(user),referral:{applied:!!referrer,agentApplied:!!agentReferrer,bonusCoins:(referrer||agentReferrer)?referralBonus:0}});
  }catch(error:any){
    if(error?.code===11000)return res.status(409).json({error:'Account or referral code already exists'});
    console.error('[REGISTER ERROR]',error);
    return res.status(500).json({error:'Could not create account'});
  }
});
app.post('/api/auth/login',async(req,res)=>{try{const identity=String(req.body.identity||'').trim().toLowerCase();const password=String(req.body.password||'');if(!identity||!password)return res.status(400).json({error:'Enter your email/phone and password'});const user=await User.findOne({$or:[{email:identity},{phone:identity}]});if(!user||!user.passwordHash||!await verifyPassword(password,user.passwordHash))return res.status(401).json({error:'Incorrect login details'});if(user.accountType&&user.accountType!=='user')return res.status(403).json({error:'This account cannot sign in through the user app'});if(!user.isActive){if(user.banUntil&&user.banUntil<=new Date()){await User.updateOne({_id:user._id},{$set:{isActive:true,banUntil:null,banReason:''}});}else{return res.status(403).json({error:'This account is suspended'});}}const token=await issueSession(user._id);return res.json({token,user:publicProfile(user)});}catch{return res.status(500).json({error:'Could not sign in'});}});
app.post('/api/auth/logout',async(req,res)=>{const token=(req.headers.authorization||'').replace(/^Bearer /,'');if(token&&token.length<=256)await Session.deleteOne({tokenHash:tokenHash(token)});res.json({ok:true});});
app.get('/api/auth/me',auth,async(req:AuthedRequest,res)=>{const user=await User.findById(req.userId);if(!user)return res.status(404).json({error:'Account not found'});let guest=null;if(req.accountType==='guest'){const settings:any=await getGuestSettings();guest={permissions:settings?.permissions||{},upgradeEnabled:settings?.upgradeEnabled===true};}res.json({user:publicProfile(user),accountType:req.accountType||'user',sessionExpiresAt:req.sessionExpiresAt||null,guest});});

app.get('/api/rewards/daily/status',auth,async(req:AuthedRequest,res)=>{
 if(req.accountType==='guest')return res.status(403).json({error:'Daily rewards are available for full accounts only'});
 const today=utcDayKey();
 const [claim,latest]=await Promise.all([DailyRewardClaim.findOne({userId:req.userId,dayKey:today}).lean(),DailyRewardClaim.findOne({userId:req.userId}).sort({dayKey:-1}).lean()]);
 const nextStreak=latest?.dayKey===previousUtcDayKey()?Number(latest?.streak||0)+1:1;
 const rewardSettings:any=await getRewardSettings();
 return res.json({claimedToday:!!claim,todayReward:claim?claim.rewardCoins:Number(rewardSettings.dailyBaseCoins||0)+(nextStreak%7===0?Number(rewardSettings.weeklyStreakBonusCoins||0):0),streak:Number(latest?.streak||0),lastClaimDay:latest?.dayKey||null});
});
app.post('/api/rewards/daily/claim',auth,async(req:AuthedRequest,res)=>{
 if(req.accountType==='guest')return res.status(403).json({error:'Daily rewards are available for full accounts only'});
 const today=utcDayKey(),yesterday=previousUtcDayKey();
 const previous:any=await DailyRewardClaim.findOne({userId:req.userId,dayKey:yesterday}).lean();
 const streak=previous?Number(previous.streak||0)+1:1;
 const rewardSettings:any=await getRewardSettings();
 const dailyBase=Math.max(0,Math.min(100000,Number(rewardSettings.dailyBaseCoins)||0));
 const weeklyBonus=Math.max(0,Math.min(100000,Number(rewardSettings.weeklyStreakBonusCoins)||0));
 const rewardCoins=dailyBase+(streak%7===0?weeklyBonus:0);
 let claim:any;
 try{claim=await DailyRewardClaim.create({userId:req.userId,dayKey:today,streak,rewardCoins});}
 catch(error:any){if(error?.code===11000){const existing:any=await DailyRewardClaim.findOne({userId:req.userId,dayKey:today}).lean();const user:any=await User.findById(req.userId).select('coinBalance').lean();return res.json({ok:true,alreadyClaimed:true,rewardCoins:existing?.rewardCoins||0,streak:existing?.streak||0,balance:Number(user?.coinBalance||0)});}throw error;}
 const idempotencyKey='daily_reward_'+today;
 const marker='coinAppliedOps.'+idempotencyKey;
 const updated:any=await User.findOneAndUpdate({_id:req.userId,[marker]:{$ne:true}},{$inc:{coinBalance:rewardCoins},$set:{[marker]:true}},{new:true}).select('coinBalance').lean();
 if(!updated){await DailyRewardClaim.deleteOne({_id:claim._id});return res.status(404).json({error:'Account not found'});}
 await CoinTransaction.updateOne({userId:req.userId,idempotencyKey},{$setOnInsert:{userId:req.userId,amount:rewardCoins,balanceAfter:Number(updated.coinBalance||0),type:'daily_reward',reason:streak%7===0?'Daily login reward + 7-day streak bonus':'Daily login reward',source:'daily_reward',actorType:'system',actorId:'system',idempotencyKey,status:'completed'}},{upsert:true});
 return res.status(201).json({ok:true,alreadyClaimed:false,rewardCoins,streak,balance:Number(updated.coinBalance||0)});
});


app.get('/api/payments/settings',auth,async(_req,res)=>{const settings:any=await getPaymentSettings();return res.json({settings:{manualBdtEnabled:settings.manualBdtEnabled===true,coinsPerBdt:Number(settings.coinsPerBdt||0),minimumBdt:Number(settings.minimumBdt||0),maximumBdt:Number(settings.maximumBdt||0),methods:settings.methods||[],instructions:settings.instructions||'',binancePayEnabled:settings.binancePayEnabled===true&&!!process.env.BINANCE_PAY_API_KEY&&!!process.env.BINANCE_PAY_SECRET_KEY,binancePayConfigured:!!process.env.BINANCE_PAY_API_KEY&&!!process.env.BINANCE_PAY_SECRET_KEY,binancePayCoinsPerUsdt:Number(settings.binancePayCoinsPerUsdt||100),binancePayMinimumUsdt:Number(settings.binancePayMinimumUsdt||1),binancePayMaximumUsdt:Number(settings.binancePayMaximumUsdt||1000),binancePaySupportedCurrencies:settings.binancePaySupportedCurrencies||['USDT','USDC','BNB','BTC']}});});

const BINANCE_PAY_HOST=(process.env.BINANCE_PAY_API_HOST||'https://bpay.binanceapi.com').replace(/\/$/,'');
if(new URL(BINANCE_PAY_HOST).protocol!=='https:')throw new Error('BINANCE_PAY_API_HOST must use HTTPS');
function binancePayConfigured(){return !!(process.env.BINANCE_PAY_API_KEY&&process.env.BINANCE_PAY_SECRET_KEY);}
async function binancePayPost(path:string,payload:Record<string,unknown>={}){
 if(!binancePayConfigured())throw new Error('Binance Pay API credentials are not configured');
 const timestamp=String(Date.now()),nonce=randomBytes(16).toString('hex'),body=JSON.stringify(payload);
 const signature=createHmac('sha512',String(process.env.BINANCE_PAY_SECRET_KEY)).update(timestamp+'\n'+nonce+'\n'+body+'\n').digest('hex').toUpperCase();
 const response=await fetch(BINANCE_PAY_HOST+path,{method:'POST',headers:{'Content-Type':'application/json','BinancePay-Timestamp':timestamp,'BinancePay-Nonce':nonce,'BinancePay-Certificate-SN':String(process.env.BINANCE_PAY_API_KEY),'BinancePay-Signature':signature},body});
 const result:any=await response.json().catch(()=>null);
 if(!response.ok||!result||result.status!=='SUCCESS'||result.code!=='000000')throw new Error(String(result?.errorMessage||'Binance Pay request failed'));
 return result;
}
let binanceNewCertificates=new Map<string,string>(),binanceNewCertificatesAt=0;
let binanceLegacyCertificates=new Map<string,string>(),binanceLegacyCertificatesAt=0;
async function loadBinanceCertificates(useNew:boolean,force=false){
 const now=Date.now(),cache=useNew?binanceNewCertificates:binanceLegacyCertificates,loaded=useNew?binanceNewCertificatesAt:binanceLegacyCertificatesAt;
 if(!force&&cache.size&&now-loaded<24*60*60*1000)return cache;
 const result=await binancePayPost(useNew?'/binancepay/openapi/certificates-new':'/binancepay/openapi/certificates',{});
 const next=new Map<string,string>();
 for(const item of Array.isArray(result.data)?result.data:[])if(item?.certSerial&&item?.certPublic)next.set(String(item.certSerial),String(item.certPublic));
 if(useNew){binanceNewCertificates=next;binanceNewCertificatesAt=now;}else{binanceLegacyCertificates=next;binanceLegacyCertificatesAt=now;}
 return next;
}
async function verifyBinancePayWebhook(req:any){
 const headers=req.headers||{},timestamp=String(headers['binancepay-timestamp']||''),nonce=String(headers['binancepay-nonce']||''),rawBody=String(req.rawBody||'');
 if(!timestamp||!nonce||!rawBody||!/^\d{13}$/.test(timestamp)||Math.abs(Date.now()-Number(timestamp))>10*60*1000)return false;
 const payload=timestamp+'\n'+nonce+'\n'+rawBody+'\n';
 const newSerial=String(headers['binancepay-certificate-sn-new']||''),newSignature=String(headers['binancepay-signature-new']||'');
 const oldSerial=String(headers['binancepay-certificate-sn']||''),oldSignature=String(headers['binancepay-signature']||'');
 if(newSerial||newSignature){
  if(!newSerial||!newSignature||!/^[A-F0-9]{32}$/.test(newSerial))return false;
  let certs=binanceNewCertificates;
  if(Date.now()-binanceNewCertificatesAt>=24*60*60*1000||(!certs.has(newSerial)&&Date.now()-binanceNewCertificatesAt>=60_000))certs=await loadBinanceCertificates(true,true);
  if(!certs.has(newSerial))return false;
  try{return verifySignature('RSA-SHA256',Buffer.from(payload),certs.get(newSerial)!,Buffer.from(newSignature,'base64'));}catch{return false;}
 }
 if(!oldSerial||!oldSignature)return false;
 let certs=binanceLegacyCertificates;
 if(Date.now()-binanceLegacyCertificatesAt>=24*60*60*1000||(!certs.has(oldSerial)&&Date.now()-binanceLegacyCertificatesAt>=60_000))certs=await loadBinanceCertificates(false,true);
 if(!certs.has(oldSerial))return false;
 try{return verifySignature('RSA-SHA256',Buffer.from(payload),certs.get(oldSerial)!,Buffer.from(oldSignature,'base64'));}catch{return false;}
}
async function settleBinancePayOrder(order:any,payment:any){
 if(!order||order.status==='paid')return true;
 const paidAmount=Number(payment.totalFee??payment.orderAmount),paidCurrency=String(payment.currency||'').toUpperCase();
 if(!Number.isFinite(paidAmount)||Math.abs(paidAmount-Number(order.amountUsdt))>0.00000001||paidCurrency!==String(order.currency||'USDT'))return false;
 const userId=order.userId,idempotencyKey='binance_pay_'+order.merchantTradeNo;
 let ledger:any=await CoinTransaction.findOne({userId,idempotencyKey});
 if(!ledger){
  try{ledger=await CoinTransaction.create({userId,amount:order.coinsToCredit,balanceAfter:null,type:'recharge',reason:'Binance Pay crypto recharge',source:'binance_pay',actorType:'system',actorId:'binance_pay',idempotencyKey,status:'pending'});}
  catch(error:any){if(error?.code!==11000)throw error;ledger=await CoinTransaction.findOne({userId,idempotencyKey});}
 }
 if(ledger?.status!=='completed'){
  const marker='coinAppliedOps.'+idempotencyKey;
  const updated:any=await User.findOneAndUpdate({_id:userId,[marker]:{$ne:true}},{$inc:{coinBalance:order.coinsToCredit},$set:{[marker]:true}},{new:true}).select('coinBalance').lean();
  if(updated)await CoinTransaction.updateOne({userId,idempotencyKey},{$set:{balanceAfter:Number(updated.coinBalance||0),status:'completed'}});
  else{
   const current:any=await User.findById(userId).select('coinBalance coinAppliedOps').lean();
   if(!current||current.coinAppliedOps?.[idempotencyKey]!==true)return false;
   await CoinTransaction.updateOne({userId,idempotencyKey},{$set:{balanceAfter:Number(current.coinBalance||0),status:'completed'}});
  }
 }
 order.status='paid';order.transactionId=String(payment.transactionId||order.transactionId||'');order.paidAt=new Date(Number(payment.transactTime)||Date.now());await order.save();
 return true;
}
app.post('/api/payments/binance/webhook',async(req:any,res)=>{
 try{
  if(!await verifyBinancePayWebhook(req))return res.status(401).json({returnCode:'FAIL',returnMessage:'Invalid Binance Pay signature'});
  const notice=req.body||{};
  if(notice.bizType!=='PAY')return res.json({returnCode:'SUCCESS',returnMessage:null});
  const payment=typeof notice.data==='string'?JSON.parse(notice.data):notice.data;
  if(!payment?.merchantTradeNo)return res.status(400).json({returnCode:'FAIL',returnMessage:'Missing merchant order reference'});
  const order:any=await BinancePayOrder.findOne({merchantTradeNo:String(payment.merchantTradeNo)});
  if(!order)return res.status(404).json({returnCode:'FAIL',returnMessage:'Order not found'});
  if(notice.bizStatus==='PAY_SUCCESS'){
   const settled=await settleBinancePayOrder(order,payment);
   if(!settled)return res.status(409).json({returnCode:'FAIL',returnMessage:'Payment details did not match the order'});
  }else if(notice.bizStatus==='PAY_CLOSED'&&order.status==='pending'){order.status='closed';await order.save();}
  return res.json({returnCode:'SUCCESS',returnMessage:null});
 }catch(error){console.error('[BINANCE PAY WEBHOOK]',error);return res.status(500).json({returnCode:'FAIL',returnMessage:'Could not process notification'});}
});
app.post('/api/payments/binance/orders',auth,async(req:AuthedRequest,res)=>{
 if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot recharge the normal wallet'});
 const settings:any=await getPaymentSettings();
 if(settings.binancePayEnabled!==true||!binancePayConfigured())return res.status(503).json({error:'Binance Pay recharge is not enabled'});
 const amount=Number(req.body.amountUsdt),idempotencyKey=String(req.body.idempotencyKey||'');
 if(!Number.isFinite(amount)||amount<Number(settings.binancePayMinimumUsdt)||amount>Number(settings.binancePayMaximumUsdt)||Math.abs(amount*100-Math.round(amount*100))>0.0000001)return res.status(400).json({error:'USDT amount is outside the configured limits or has more than two decimals'});
 if(!/^[a-f0-9-]{16,80}$/i.test(idempotencyKey))return res.status(400).json({error:'A valid idempotency key is required'});
 const coinsToCredit=Math.floor(amount*Number(settings.binancePayCoinsPerUsdt));
 if(!Number.isSafeInteger(coinsToCredit)||coinsToCredit<1||coinsToCredit>100000000)return res.status(400).json({error:'Configured USDT-to-Coin rate produces an invalid credit'});
 const existing:any=await BinancePayOrder.findOne({userId:req.userId,idempotencyKey});
 if(existing)return res.json({ok:true,order:{id:String(existing._id),merchantTradeNo:existing.merchantTradeNo,amountUsdt:existing.amountUsdt,coinsToCredit:existing.coinsToCredit,status:existing.status,checkoutUrl:existing.checkoutUrl,qrContent:existing.qrContent,qrcodeLink:existing.qrcodeLink,expiresAt:existing.expiresAt}});
 const recentPending=await BinancePayOrder.countDocuments({userId:req.userId,status:{$in:['creating','pending']},createdAt:{$gte:new Date(Date.now()-10*60*1000)}});
 if(recentPending>=5)return res.status(429).json({error:'You already have several recent pending Binance Pay orders. Complete or wait for an existing order first.'});
 const merchantTradeNo='DP'+randomBytes(14).toString('hex').toUpperCase();
 const order:any=await BinancePayOrder.create({userId:req.userId,merchantTradeNo,idempotencyKey,amountUsdt:amount,coinsToCredit,currency:'USDT',status:'creating'});
 try{
  const payload:any={env:{terminalType:'WEB'},merchantTradeNo,orderAmount:amount,currency:'USDT',description:'Discover Coin Recharge',goodsDetails:[{goodsType:'02',goodsCategory:'6000',referenceGoodsId:merchantTradeNo,goodsName:'Discover Coin Recharge',goodsDetail:coinsToCredit+' Discover Coins'}],supportPayCurrency:(settings.binancePaySupportedCurrencies||['USDT']).join(','),orderExpireTime:Date.now()+30*60*1000,passThroughInfo:merchantTradeNo};
  const webhookUrl=String(process.env.BINANCE_PAY_WEBHOOK_URL||'').trim();
  if(webhookUrl){const parsed=new URL(webhookUrl);if(parsed.protocol!=='https:')throw new Error('BINANCE_PAY_WEBHOOK_URL must use HTTPS');payload.webhookUrl=webhookUrl;}
  const result=await binancePayPost('/binancepay/openapi/v3/order',payload),data=result.data||{};
  const checkoutUrl=String(data.checkoutUrl||'');
  if(!checkoutUrl||new URL(checkoutUrl).protocol!=='https:'||!(new URL(checkoutUrl).hostname==='binance.com'||new URL(checkoutUrl).hostname.endsWith('.binance.com')))throw new Error('Binance Pay returned an invalid checkout URL');
  order.prepayId=String(data.prepayId||'');order.checkoutUrl=checkoutUrl;order.qrContent=String(data.qrContent||'');order.qrcodeLink=String(data.qrcodeLink||'');order.expiresAt=data.expireTime?new Date(Number(data.expireTime)):new Date(Date.now()+30*60*1000);order.status='pending';await order.save();
  return res.status(201).json({ok:true,order:{id:String(order._id),merchantTradeNo,amountUsdt:amount,coinsToCredit,status:order.status,checkoutUrl,qrContent:order.qrContent,qrcodeLink:order.qrcodeLink,expiresAt:order.expiresAt}});
 }catch(error){order.status='failed';await order.save();console.error('[BINANCE PAY ORDER ERROR]',error);return res.status(502).json({error:error instanceof Error?error.message:'Could not create Binance Pay order'});}
});
app.get('/api/payments/binance/orders',auth,async(req:AuthedRequest,res)=>{
 if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot recharge the normal wallet'});
 const rows=await BinancePayOrder.find({userId:req.userId}).sort({createdAt:-1}).limit(30).lean();
 return res.json({orders:rows.map((order:any)=>({id:String(order._id),merchantTradeNo:order.merchantTradeNo,amountUsdt:order.amountUsdt,coinsToCredit:order.coinsToCredit,status:order.status,checkoutUrl:order.checkoutUrl,expiresAt:order.expiresAt,createdAt:order.createdAt||null}))});
});
app.post('/api/payments/binance/orders/:id/refresh',auth,async(req:AuthedRequest,res)=>{
 if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot recharge the normal wallet'});
 const order:any=await BinancePayOrder.findOne({_id:req.params.id,userId:req.userId});
 if(!order)return res.status(404).json({error:'Payment order not found'});
 if(order.status==='pending'){
  try{
   const result=await binancePayPost('/binancepay/openapi/v2/order/query',{merchantTradeNo:order.merchantTradeNo}),data=result.data||{};
   if(data.status==='PAID'){
    if(!await settleBinancePayOrder(order,{...data,totalFee:data.orderAmount,currency:data.currency}))return res.status(409).json({error:'Binance payment amount or currency did not match this order'});
   }else if(['CANCELED','ERROR','EXPIRED','FULL_REFUNDED','REFUNDED'].includes(String(data.status))){order.status='closed';await order.save();}
  }catch(error){return res.status(502).json({error:error instanceof Error?error.message:'Could not verify Binance Pay order'});}
 }
 return res.json({ok:true,order:{id:String(order._id),merchantTradeNo:order.merchantTradeNo,amountUsdt:order.amountUsdt,coinsToCredit:order.coinsToCredit,status:order.status,checkoutUrl:order.checkoutUrl,expiresAt:order.expiresAt}});
});

app.get('/api/payments/recharges',auth,async(req:AuthedRequest,res)=>{if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot recharge the normal wallet'});const rows=await RechargeRequest.find({userId:req.userId}).sort({createdAt:-1}).limit(100).lean();return res.json({requests:rows.map((r:any)=>({id:String(r._id),method:r.method,amountBdt:r.amountBdt,coinsCredited:r.coinsCredited||0,status:r.status,transactionReference:decryptPayoutAccount(r.transactionReferenceEncrypted),reviewNote:r.reviewNote||'',createdAt:r.createdAt||null}))});});
app.post('/api/payments/recharges',auth,async(req:AuthedRequest,res)=>{if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot recharge the normal wallet'});const settings:any=await getPaymentSettings();if(settings.manualBdtEnabled!==true)return res.status(403).json({error:'Manual BDT recharge is currently disabled'});const amountBdt=Number(req.body.amountBdt),method=String(req.body.method||''),senderAccount=String(req.body.senderAccount||'').trim(),transactionReference=String(req.body.transactionReference||'').trim(),idempotencyKey=String(req.body.idempotencyKey||'');if(!Number.isInteger(amountBdt)||amountBdt<Number(settings.minimumBdt)||amountBdt>Number(settings.maximumBdt))return res.status(400).json({error:'Recharge amount is outside the configured limits'});if(!Array.isArray(settings.methods)||!settings.methods.includes(method))return res.status(400).json({error:'This payment method is not enabled'});if(senderAccount.length<4||senderAccount.length>100||transactionReference.length<6||transactionReference.length>100)return res.status(400).json({error:'Enter valid sender account and transaction reference details'});if(!/^[a-f0-9-]{16,80}$/i.test(idempotencyKey))return res.status(400).json({error:'A valid idempotency key is required'});if(!payoutEncryptionConfigured())return res.status(503).json({error:'Payment detail encryption is not configured on the server'});const senderAccountEncrypted=encryptPayoutAccount(senderAccount),transactionReferenceEncrypted=encryptPayoutAccount(transactionReference);try{const request=await RechargeRequest.create({userId:req.userId,method,amountBdt,senderAccountEncrypted,transactionReferenceEncrypted,status:'pending',idempotencyKey});return res.status(201).json({ok:true,request:{id:String(request._id),amountBdt,method,status:'pending'}});}catch(error:any){if(error?.code===11000){const existing:any=await RechargeRequest.findOne({userId:req.userId,idempotencyKey}).lean();if(!existing)return res.status(409).json({error:'This payment transaction reference has already been submitted'});return res.json({ok:true,duplicate:true,request:{id:String(existing._id),amountBdt:existing.amountBdt,method:existing.method,status:existing.status}});}throw error;}});
app.get('/api/withdrawals/eligibility',auth,async(req:AuthedRequest,res)=>{if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot withdraw coins'});const settings:any=await getWithdrawalSettings();const user:any=await User.findById(req.userId).select('coinBalance createdAt referralCount verification.status').lean();if(!user)return res.status(404).json({error:'Account not found'});const ageDays=Math.max(0,Math.floor((Date.now()-new Date(user.createdAt||Date.now()).getTime())/86400000));const checks=[{key:'enabled',label:'Withdrawals enabled',passed:settings.withdrawalsEnabled===true},{key:'profileVerification',label:'Profile verification approved',passed:settings.requireVerifiedProfile!==true||user.verification?.status==='verified'},{key:'accountAge',label:'Minimum account age',passed:ageDays>=Number(settings.minimumAccountAgeDays||0)},{key:'referrals',label:'Minimum referrals',passed:Number(user.referralCount||0)>=Number(settings.minimumReferralCount||0)},{key:'minimumBalance',label:'Minimum withdrawal balance',passed:Number(user.coinBalance||0)>=Number(settings.minimumCoins||0)}];return res.json({eligible:checks.every(c=>c.passed),balance:Number(user.coinBalance||0),settings:{minimumCoins:settings.minimumCoins,maximumCoins:settings.maximumCoins,feePercent:settings.feePercent},checks});});
app.get('/api/withdrawals',auth,async(req:AuthedRequest,res)=>{if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot withdraw coins'});const rows=await Withdrawal.find({userId:req.userId}).sort({createdAt:-1}).limit(100).lean();return res.json({withdrawals:rows.map((w:any)=>({id:String(w._id),amount:w.amount,feeCoins:w.feeCoins,netCoins:w.netCoins,payoutMethod:w.payoutMethod,payoutAccount:decryptPayoutAccount(w.payoutAccountEncrypted),status:w.status,reviewNote:w.reviewNote||'',createdAt:w.createdAt||null}))});});
app.post('/api/withdrawals',auth,async(req:AuthedRequest,res)=>{if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot withdraw coins'});const settings:any=await getWithdrawalSettings();if(settings.withdrawalsEnabled!==true)return res.status(403).json({error:'Coin withdrawals are currently disabled'});const amount=Number(req.body.amount),payoutMethod=String(req.body.payoutMethod||''),payoutAccount=String(req.body.payoutAccount||'').trim(),idempotencyKey=String(req.body.idempotencyKey||'');if(!Number.isInteger(amount)||amount<Number(settings.minimumCoins)||amount>Number(settings.maximumCoins))return res.status(400).json({error:'Withdrawal amount is outside the configured limits'});if(!['bkash','nagad','bank','other'].includes(payoutMethod))return res.status(400).json({error:'Choose a valid payout method'});if(payoutAccount.length<4||payoutAccount.length>100)return res.status(400).json({error:'Enter valid payout account details'});if(!/^[a-f0-9-]{16,80}$/i.test(idempotencyKey))return res.status(400).json({error:'A valid idempotency key is required'});const user:any=await User.findById(req.userId).select('coinBalance createdAt referralCount verification.status').lean();if(!user)return res.status(404).json({error:'Account not found'});const ageDays=Math.max(0,Math.floor((Date.now()-new Date(user.createdAt||Date.now()).getTime())/86400000));if(settings.requireVerifiedProfile===true&&user.verification?.status!=='verified')return res.status(403).json({error:'Admin-approved profile verification is required'});if(ageDays<Number(settings.minimumAccountAgeDays||0))return res.status(403).json({error:'Minimum account age requirement is not met'});if(Number(user.referralCount||0)<Number(settings.minimumReferralCount||0))return res.status(403).json({error:'Minimum referral requirement is not met'});if(!payoutEncryptionConfigured())return res.status(503).json({error:'Payout encryption is not configured on the server'});const payoutAccountEncrypted=encryptPayoutAccount(payoutAccount);const feeCoins=Math.floor(amount*Number(settings.feePercent||0)/100),netCoins=amount-feeCoins;let withdrawal:any;try{withdrawal=await Withdrawal.create({userId:req.userId,amount,feeCoins,netCoins,payoutMethod,payoutAccountEncrypted,status:'pending',idempotencyKey});}catch(error:any){if(error?.code===11000){const existing:any=await Withdrawal.findOne({userId:req.userId,idempotencyKey}).lean();return res.json({ok:true,duplicate:true,withdrawal:existing?{id:String(existing._id),amount:existing.amount,feeCoins:existing.feeCoins,netCoins:existing.netCoins,status:existing.status}:null});}throw error;}const marker='coinAppliedOps.withdrawal_'+String(withdrawal._id);const updated:any=await User.findOneAndUpdate({_id:req.userId,coinBalance:{$gte:amount},[marker]:{$ne:true}},{$inc:{coinBalance:-amount},$set:{[marker]:true}},{new:true}).select('coinBalance').lean();if(!updated){await Withdrawal.deleteOne({_id:withdrawal._id});return res.status(402).json({error:'Insufficient coin balance'});}await CoinTransaction.updateOne({userId:req.userId,idempotencyKey:'withdrawal_hold_'+String(withdrawal._id)},{$setOnInsert:{userId:req.userId,amount:-amount,balanceAfter:Number(updated.coinBalance||0),type:'withdrawal_hold',reason:'Coins reserved for withdrawal request',source:'withdrawal',actorType:'system',actorId:'system',idempotencyKey:'withdrawal_hold_'+String(withdrawal._id),status:'completed'}},{upsert:true});return res.status(201).json({ok:true,withdrawal:{id:String(withdrawal._id),amount,feeCoins,netCoins,status:'pending'},balance:Number(updated.coinBalance||0)});});

app.get('/api/sessions',auth,async(req:AuthedRequest,res)=>{const sessions=await Session.find({userId:req.userId,expiresAt:{$gt:new Date()}}).sort({createdAt:-1}).limit(30).lean();return res.json({sessions:sessions.map((session:any)=>({id:String(session._id),createdAt:session.createdAt||null,expiresAt:session.expiresAt,current:String(session._id)===String(req.sessionId)}))});});
app.delete('/api/sessions/:id',auth,async(req:AuthedRequest,res)=>{if(!Types.ObjectId.isValid(String(req.params.id)))return res.status(400).json({error:'Invalid session id'});const result=await Session.deleteOne({_id:req.params.id,userId:req.userId});return result.deletedCount?res.json({ok:true}):res.status(404).json({error:'Session not found'});});
app.post('/api/sessions/revoke-others',auth,async(req:AuthedRequest,res)=>{const result=await Session.deleteMany({userId:req.userId,_id:{$ne:req.sessionId}});return res.json({ok:true,revoked:Number(result.deletedCount||0)});});
app.get('/api/wallet',auth,async(req:AuthedRequest,res)=>{
  if(req.accountType==='guest')return res.status(403).json({error:'Guest wallet is not enabled until separate guest coin accounting is available'});
  try{
    const [user,transactions]=await Promise.all([
      User.findById(req.userId).select('coinBalance diamondBalance'),
      CoinTransaction.find({userId:req.userId,status:'completed'}).sort({createdAt:-1}).limit(50).select('amount balanceAfter type reason source createdAt').lean()
    ]);
    if(!user)return res.status(404).json({error:'Account not found'});
    const diamondRows=await DiamondTransaction.find({userId:req.userId,status:'completed'}).sort({createdAt:-1}).limit(100).lean();
    res.json({balance:Number(user.coinBalance||0),diamondBalance:Number(user.diamondBalance||0),transactions,diamondTransactions:diamondRows.map((row:any)=>({id:String(row._id),amount:row.amount,balanceAfter:row.balanceAfter,type:row.type,reason:row.reason,createdAt:row.createdAt||null}))});
  }catch{return res.status(500).json({error:'Could not load wallet'});}
});

const otpDigest=(code:string)=>createHash('sha256').update(String(process.env.DISCOVER_OTP_SECRET||process.env.SESSION_SECRET||'discover-otp-configure-a-secret')+':'+code).digest('hex');
async function deliverOtp(channel:'email'|'phone',destination:string,code:string){
  const message='Your Discover verification code is '+code+'. It expires in 10 minutes. Do not share this code.';
  if(channel==='email'){
    const key=process.env.RESEND_API_KEY||'',from=process.env.DISCOVER_EMAIL_FROM||'';
    if(!key||!from)throw new Error('Email OTP provider is not configured');
    const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({from,to:[destination],subject:'Your Discover verification code',text:message})});
    if(!response.ok)throw new Error('Email delivery failed');
    return;
  }
  const sid=process.env.TWILIO_ACCOUNT_SID||'',token=process.env.TWILIO_AUTH_TOKEN||'',from=process.env.TWILIO_PHONE_NUMBER||'';
  if(!sid||!token||!from)throw new Error('SMS OTP provider is not configured');
  const body=new URLSearchParams({To:destination,From:from,Body:message});
  const response=await fetch('https://api.twilio.com/2010-04-01/Accounts/'+sid+'/Messages.json',{method:'POST',headers:{Authorization:'Basic '+Buffer.from(sid+':'+token).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body});
  if(!response.ok)throw new Error('SMS delivery failed');
}
app.get('/api/otp/status',auth,async(req:AuthedRequest,res)=>{
  if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot verify contacts'});
  const user:any=await User.findById(req.userId).select('email phone contactVerification').lean();
  if(!user)return res.status(404).json({error:'Account not found'});
  return res.json({email:user.email||'',phone:user.phone||'',emailVerified:user.contactVerification?.emailVerified===true,phoneVerified:user.contactVerification?.phoneVerified===true,firstRewardClaimed:user.contactVerification?.firstRewardClaimed===true});
});
app.post('/api/otp/send',auth,async(req:AuthedRequest,res)=>{
  if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot verify contacts'});
  const channel=String(req.body.channel||'') as 'email'|'phone';
  if(!['email','phone'].includes(channel))return res.status(400).json({error:'Choose email or phone verification'});
  const user:any=await User.findById(req.userId).select('email phone contactVerification').lean();
  if(!user)return res.status(404).json({error:'Account not found'});
  const destination=String(channel==='email'?user.email||'':user.phone||'').trim();
  if(!destination)return res.status(400).json({error:'Add an email address or phone number to your account first'});
  if(user.contactVerification?.[channel+'Verified']===true)return res.status(409).json({error:'This contact is already verified'});
  const recent=await OtpChallenge.findOne({userId:req.userId,channel,createdAt:{$gt:new Date(Date.now()-60*1000)}}).sort({createdAt:-1}).lean();
  if(recent)return res.status(429).json({error:'Wait 60 seconds before requesting another code'});
  const recentCount=await OtpChallenge.countDocuments({userId:req.userId,channel,createdAt:{$gt:new Date(Date.now()-30*60*1000)}});
  if(recentCount>=5)return res.status(429).json({error:'Too many OTP requests. Try again later'});
  const code=String(randomInt(100000,1000000));
  const challenge=await OtpChallenge.create({userId:req.userId,channel,destination,codeHash:otpDigest(code),attempts:0,expiresAt:new Date(Date.now()+10*60*1000)});
  try{await deliverOtp(channel,destination,code);}
  catch(error:any){await OtpChallenge.deleteOne({_id:challenge._id});return res.status(503).json({error:error?.message||'OTP provider is unavailable'});}
  return res.json({ok:true,channel,expiresInSeconds:600,resendAfterSeconds:60});
});
app.post('/api/otp/verify',auth,async(req:AuthedRequest,res)=>{
  if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot verify contacts'});
  const channel=String(req.body.channel||'') as 'email'|'phone';
  const code=String(req.body.code||'').trim();
  if(!['email','phone'].includes(channel)||!/^\d{6}$/.test(code))return res.status(400).json({error:'Enter the six-digit verification code'});
  const challenge:any=await OtpChallenge.findOne({userId:req.userId,channel,consumedAt:null,expiresAt:{$gt:new Date()}}).sort({createdAt:-1});
  if(!challenge)return res.status(400).json({error:'Code expired or not found. Request a new code'});
  if(challenge.attempts>=5){await OtpChallenge.deleteOne({_id:challenge._id});return res.status(429).json({error:'Too many incorrect attempts. Request a new code'});}
  if(challenge.codeHash!==otpDigest(code)){
    challenge.attempts+=1;await challenge.save();
    return res.status(400).json({error:'Incorrect verification code',attemptsRemaining:Math.max(0,5-challenge.attempts)});
  }
  challenge.consumedAt=new Date();await challenge.save();
  const field='contactVerification.'+channel+'Verified';
  const marker='contactVerification.firstRewardClaimed';
  const rewardSettings:any=await getRewardSettings();
  const otpReward=Math.max(0,Math.min(100000,Number(rewardSettings.otpVerificationBonusCoins)||0));
  const update:any=await User.findOneAndUpdate({_id:req.userId,[marker]:{$ne:true}},{$set:{[field]:true,[marker]:true},$inc:{coinBalance:otpReward}},{new:true}).select('coinBalance').lean();
  if(update){
    await CoinTransaction.updateOne({userId:req.userId,idempotencyKey:'first_otp_verification_bonus'},{$setOnInsert:{userId:req.userId,amount:otpReward,balanceAfter:Number(update.coinBalance||0),type:'otp_reward',reason:'First successful contact OTP verification reward',source:'otp_verification',actorType:'system',actorId:'system',idempotencyKey:'first_otp_verification_bonus',status:'completed'}},{upsert:true});
  }else{
    await User.updateOne({_id:req.userId},{$set:{[field]:true}});
  }
  const latest:any=await User.findById(req.userId).select('contactVerification coinBalance').lean();
  return res.json({ok:true,channel,emailVerified:latest?.contactVerification?.emailVerified===true,phoneVerified:latest?.contactVerification?.phoneVerified===true,rewardCoins:update?otpReward:0,balance:Number(latest?.coinBalance||0)});
});
function verificationStatus(user:any){return {status:user?.verification?.status||'unverified',submittedAt:user?.verification?.submittedAt||null,reviewedAt:user?.verification?.reviewedAt||null,reviewNote:user?.verification?.reviewNote||''};}
app.get('/api/verification/status',auth,async(req:AuthedRequest,res)=>{
  if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot submit profile verification'});
  const user:any=await User.findById(req.userId).select('verification').lean();
  if(!user)return res.status(404).json({error:'Account not found'});
  return res.json({verification:verificationStatus(user)});
});
app.post('/api/verification/submit',auth,(req,res,next)=>{
  if((req as AuthedRequest).accountType==='guest')return res.status(403).json({error:'Guest accounts cannot submit profile verification'});
  verificationUpload.fields([{name:'ordinaryPhoto',maxCount:1},{name:'livePhoto',maxCount:1}])(req,res,(error:any)=>{
    if(error)return res.status(400).json({error:error.message||'Verification upload failed'});
    next();
  });
},async(req:AuthedRequest,res)=>{
  const files=(req.files||{}) as Record<string,Express.Multer.File[]>;
  const ordinary=files.ordinaryPhoto?.[0],live=files.livePhoto?.[0];
  const cleanup=async()=>{for(const file of [ordinary,live])if(file)await unlink(file.path).catch(()=>undefined);};
  if(!ordinary||!live){await cleanup();return res.status(400).json({error:'Upload both an ordinary photo and a live photo'});}
  const user:any=await User.findById(req.userId).select('verification').lean();
  if(!user){await cleanup();return res.status(404).json({error:'Account not found'});}
  if(user.verification?.status==='verified'){await cleanup();return res.status(409).json({error:'Your profile is already verified'});}
  if(user.verification?.status==='pending'){await cleanup();return res.status(409).json({error:'Your verification request is already under review'});}
  const oldPaths=[user.verification?.ordinaryPhotoPath,user.verification?.livePhotoPath].filter(Boolean);
  await User.updateOne({_id:req.userId},{$set:{verification:{status:'pending',ordinaryPhotoPath:ordinary.path,livePhotoPath:live.path,submittedAt:new Date(),reviewedAt:null,reviewedBy:'',reviewNote:''}}});
  for(const oldPath of oldPaths)if(resolve(String(oldPath)).startsWith(verificationDir+'/'))await unlink(String(oldPath)).catch(()=>undefined);
  return res.status(201).json({ok:true,verification:{status:'pending',submittedAt:new Date(),reviewedAt:null,reviewNote:''}});
});
app.post('/api/profile/avatar',auth,guestPermission('profileEditing'),guestPermission('imageUploads'),(req,res,next)=>{
  upload.single('avatar')(req,res,(error:any)=>{
    if(error)return res.status(400).json({error:error.message||'Image upload failed'});
    next();
  });
},async(req:AuthedRequest,res)=>{
  if(!req.file)return res.status(400).json({error:'Choose an image first'});
  const avatarUrl='/api/uploads/'+req.file.filename;
  const user=await User.findByIdAndUpdate(req.userId,{$set:{'profile.avatarUrl':avatarUrl}},{new:true});
  if(!user)return res.status(404).json({error:'Account not found'});
  res.json({avatarUrl,user:publicProfile(user)});
});

app.get('/api/profile/privacy',auth,async(req:AuthedRequest,res)=>{
 const user:any=await User.findById(req.userId).select('profile.visibility profile.allowProfileVisits').lean();
 return res.json({privacy:{visibility:user?.profile?.visibility||'public',allowProfileVisits:user?.profile?.allowProfileVisits!==false}});
});
app.patch('/api/profile/privacy',auth,async(req:AuthedRequest,res)=>{
 if(req.accountType==='guest')return res.status(403).json({error:'Privacy settings are available for full accounts only'});
 const visibility=String(req.body.visibility||'public');
 const allowProfileVisits=req.body.allowProfileVisits!==false;
 if(!['public','followers','private'].includes(visibility))return res.status(400).json({error:'Choose a valid profile visibility'});
 await User.updateOne({_id:req.userId},{$set:{'profile.visibility':visibility,'profile.allowProfileVisits':allowProfileVisits}});
 return res.json({ok:true,privacy:{visibility,allowProfileVisits}});
});

app.patch('/api/profile/call-rates',auth,async(req:AuthedRequest,res)=>{if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot set call rates'});const audioCallRate=Number(req.body.audioCallRate),videoCallRate=Number(req.body.videoCallRate);if(!Number.isInteger(audioCallRate)||audioCallRate<0||audioCallRate>10000||!Number.isInteger(videoCallRate)||videoCallRate<0||videoCallRate>10000)return res.status(400).json({error:'Call rates must be whole numbers from 0 to 10,000 coins per minute'});await User.updateOne({_id:req.userId},{$set:{'profile.audioCallRate':audioCallRate,'profile.videoCallRate':videoCallRate}});return res.json({ok:true,audioCallRate,videoCallRate});});
app.patch('/api/profile',auth,guestPermission('profileEditing'),async(req:AuthedRequest,res)=>{const displayName=String(req.body.displayName||'').trim();const country=String(req.body.country||'').trim();const language=String(req.body.language||'').trim();const bio=String(req.body.bio||'').trim();let avatarUrl=String(req.body.avatarUrl||'').trim();if(req.accountType==='guest'){const settings:any=await getGuestSettings();if(settings?.permissions?.imageUploads!==true){const current:any=await User.findById(req.userId).select('profile.avatarUrl').lean();avatarUrl=String(current?.profile?.avatarUrl||'');}else if(avatarUrl&&!/^\/api\/uploads\/[a-f0-9]{32}\.(?:jpg|png|webp)$/i.test(avatarUrl))return res.status(400).json({error:'Guest profile photos must be uploaded through the image upload endpoint'});}const gender=String(req.body.gender||'other').trim().toLowerCase();if(displayName.length<2||displayName.length>50)return res.status(400).json({error:'Name must be 2–50 characters'});if(bio.length>300)return res.status(400).json({error:'Bio must be 300 characters or less'});if(!['male','female','other'].includes(gender))return res.status(400).json({error:'Choose a valid gender'});if(avatarUrl&&!(/^https:\/\//i.test(avatarUrl)||/^\/api\/uploads\/[a-f0-9]{32}\.(?:jpg|png|webp)$/i.test(avatarUrl)))return res.status(400).json({error:'Profile image must be an uploaded image or HTTPS URL'});const user=await User.findByIdAndUpdate(req.userId,{$set:{'profile.displayName':displayName,'profile.country':country,'profile.language':language,'profile.bio':bio,'profile.avatarUrl':avatarUrl,'profile.gender':gender,'profile.isComplete':true}},{new:true});if(!user)return res.status(404).json({error:'Account not found'});res.json({user:publicProfile(user)});});
app.get('/api/discover/profiles',auth,guestPermission('discover'),async(req:AuthedRequest,res)=>{
  const limit=Math.min(Math.max(Number(req.query.limit)||30,1),60);
  const q=String(req.query.q||'').trim().slice(0,80);
  if(req.accountType==='guest'&&q){
    const settings:any=await getGuestSettings();
    if(settings?.permissions?.search!==true)return res.status(403).json({error:'Guest search is disabled'});
  }
  const filter:any={$and:[publicUserFilter(),{'profile.isComplete':true,isActive:true}]};
   if(q){const safe=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const publicId=q.toUpperCase().startsWith('DC')?q.slice(2):'';const idMatch=/^[a-f0-9]{24}$/i.test(publicId)?[{_id:publicId}]:[];filter.$and.push({$or:[...idMatch,{'profile.displayName':{$regex:safe,$options:'i'}},{'profile.country':{$regex:safe,$options:'i'}},{'profile.language':{$regex:safe,$options:'i'}}]});}
  const followed=await DiscoverFollow.find({followerId:req.userId}).distinct('followingId');
  const blockedRows=await DiscoverBlock.find({$or:[{blockerId:req.userId},{blockedId:req.userId}]}).select('blockerId blockedId').lean();
  const blockedIds=blockedRows.map((row:any)=>String(row.blockerId)===String(req.userId)?row.blockedId:row.blockerId);
  filter.$and.push({_id:{$nin:blockedIds}});
  filter.$and.push({$or:[{'profile.visibility':{$in:['public',null]}}, {_id:{$in:followed}}]});
  const users=await User.find(filter).sort({createdAt:-1}).limit(limit).select('profile verification createdAt');
  if(req.accountType==='guest'){
    const settings:any=await getGuestSettings();
    const allowed=await consumeGuestProfiles(req.userId!,users.length,Number(settings.maxProfilesPerDay)||0);
    if(!allowed)return res.status(429).json({error:'Daily Guest profile viewing limit reached'});
  }
  res.json({profiles:users.map(publicProfile)});
});
app.get('/api/randoms/matches',auth,guestPermission('randoms'),async(req:AuthedRequest,res)=>{
  if(req.accountType==='guest'){
    const settings:any=await getGuestSettings();
    if(settings?.permissions?.profileViewing!==true)return res.status(403).json({error:'Guest profile viewing is disabled'});
  }
  const gender=String(req.query.gender||'').trim().toLowerCase();
  const country=String(req.query.country||'').trim().toUpperCase();
  const language=String(req.query.language||'').trim().slice(0,40);
  const limit=Math.max(1,Math.min(24,Number(req.query.limit)||12));
  const excluded=String(req.query.exclude||'').split(',').map(value=>value.trim()).filter(value=>Types.ObjectId.isValid(value)).slice(0,50);
  if(gender&&!['male','female','other'].includes(gender))return res.status(400).json({error:'Invalid gender filter'});
  if(country&&!/^[A-Z]{2,3}$/.test(country))return res.status(400).json({error:'Country filter must be a 2 or 3 character code'});
  const viewer=await User.findById(req.userId).select('profile').lean();
  if(!viewer)return res.status(404).json({error:'Account not found'});
  const followed=await DiscoverFollow.find({followerId:req.userId}).distinct('followingId');
  const blockedRows=await DiscoverBlock.find({$or:[{blockerId:req.userId},{blockedId:req.userId}]}).select('blockerId blockedId').lean();
  const blockedIds=blockedRows.map((row:any)=>String(row.blockerId)===String(req.userId)?row.blockedId:row.blockerId);
  const match:any={$and:[publicUserFilter(),{'profile.isComplete':true,isActive:true},{_id:{$nin:[req.userId,...excluded,...blockedIds]}},{$or:[{'profile.visibility':{$in:['public',null]}},{_id:{$in:followed}}]}]};
  if(gender)match.$and.push({'profile.gender':gender});
  if(country)match.$and.push({'profile.country':country});
  if(language){const safeLanguage=language.replace(/[.*+?^\${}()|[\]\\]/g,'\\$&');match.$and.push({'profile.language':{$regex:safeLanguage,$options:'i'}});}
  const candidates=await User.aggregate([{$match:match},{$sample:{size:100}},{$project:{profile:1,verification:1,referralCode:1,referralCount:1,accountKind:1}}]);
  const ownCountry=String(viewer.profile?.country||'').trim().toUpperCase(),ownLanguage=String(viewer.profile?.language||'').trim().toLowerCase();
  const ranked=candidates.map((candidate:any)=>{
    const reasons:string[]=[];let score=35;
    const candidateCountry=String(candidate.profile?.country||'').trim().toUpperCase();
    const candidateLanguage=String(candidate.profile?.language||'').trim().toLowerCase();
    if(ownCountry&&candidateCountry&&ownCountry===candidateCountry){score+=25;reasons.push('Same country');}
    if(ownLanguage&&candidateLanguage&&ownLanguage===candidateLanguage){score+=35;reasons.push('Same language');}
    if(candidate.verification?.status==='verified'){score+=5;reasons.push('Verified profile');}
    if(candidate.accountKind&&candidate.accountKind!=='human')reasons.push(candidate.accountKind+' account');
    return {profile:publicProfile(candidate),matchScore:Math.min(100,score),matchReasons:reasons};
  }).sort((a:any,b:any)=>b.matchScore-a.matchScore);
  const results=ranked.slice(0,limit);
  if(req.accountType==='guest'&&results.length){
    const settings:any=await getGuestSettings();
    if(!await consumeGuestProfiles(req.userId!,results.length,Number(settings.maxProfilesPerDay)||0))return res.status(429).json({error:'Daily Guest profile viewing limit reached'});
  }
  return res.json({matches:results,totalCandidates:candidates.length});
});
app.get('/api/randoms/profile',auth,guestPermission('randoms'),async(req:AuthedRequest,res)=>{
  if(req.accountType==='guest'){
    const settings:any=await getGuestSettings();
    if(settings?.permissions?.profileViewing!==true)return res.status(403).json({error:'Guest profile viewing is disabled'});
  }
  const gender=String(req.query.gender||'').trim().toLowerCase();
  const country=String(req.query.country||'').trim().toUpperCase();
  const language=String(req.query.language||'').trim().slice(0,40);
  const excluded=String(req.query.exclude||'').split(',').map(value=>value.trim()).filter(value=>Types.ObjectId.isValid(value)).slice(0,50);
  if(gender&&!['male','female','other'].includes(gender))return res.status(400).json({error:'Invalid gender filter'});
  if(country&&(country.length<2||country.length>3))return res.status(400).json({error:'Country filter must be a 2 or 3 character code'});
  const followed=await DiscoverFollow.find({followerId:req.userId}).distinct('followingId');
  const blockedRows=await DiscoverBlock.find({$or:[{blockerId:req.userId},{blockedId:req.userId}]}).select('blockerId blockedId').lean();
  const blockedIds=blockedRows.map((row:any)=>String(row.blockerId)===String(req.userId)?row.blockedId:row.blockerId);
  const match:any={$and:[publicUserFilter(),{'profile.isComplete':true,isActive:true},{_id:{$nin:[req.userId,...excluded,...blockedIds]}},{$or:[{'profile.visibility':{$in:['public',null]}},{_id:{$in:followed}}]}]};
  if(gender)match.$and.push({'profile.gender':gender});
  if(country)match.$and.push({'profile.country':country});
  if(language)match.$and.push({'profile.language':{$regex:language.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),$options:'i'}});
  const users=await User.aggregate([{$match:match},{$sample:{size:1}},{$project:{profile:1,verification:1,referralCode:1,referralCount:1}}]);
  if(!users.length)return res.status(404).json({error:'No matching profiles found. Try changing your filters.'});
  if(req.accountType==='guest'){
    const settings:any=await getGuestSettings();
    if(!await consumeGuestProfiles(req.userId!,1,Number(settings.maxProfilesPerDay)||0))return res.status(429).json({error:'Daily Guest profile viewing limit reached'});
  }
  return res.json({profile:publicProfile(users[0])});
});
app.get('/api/users/by-public-id/:publicId',auth,guestPermission('profileViewing'),async(req:AuthedRequest,res)=>{
  const publicId=String(req.params.publicId||'').trim().toUpperCase();
  const rawId=publicId.startsWith('DC')?publicId.slice(2):'';
  if(!/^[A-F0-9]{24}$/.test(rawId))return res.status(400).json({error:'Enter a valid Discover User ID'});
  const user=await User.findOne({$and:[publicUserFilter(),{_id:rawId,'profile.isComplete':true,isActive:true}]}).select('profile verification');
  if(!user)return res.status(404).json({error:'User not found'});
  if(!await canViewProfile(req.userId,user))return res.status(404).json({error:'Profile not found'});
  if(req.accountType==='guest'){
    const settings:any=await getGuestSettings();
    if(!await consumeGuestProfiles(req.userId!,1,Number(settings.maxProfilesPerDay)||0))return res.status(429).json({error:'Daily Guest profile viewing limit reached'});
  }
  return res.json({profile:publicProfile(user)});
});

app.get('/api/profiles/:id',auth,guestPermission('profileViewing'),async(req:AuthedRequest,res)=>{
  const profileId=String(req.params.id||'');
  if(!Types.ObjectId.isValid(profileId))return res.status(400).json({error:'Invalid profile id'});
  let user:any=await User.findOne({$and:[publicUserFilter(),{_id:profileId,'profile.isComplete':true,isActive:true}]}).select('profile verification');
  if(!user&&req.accountType!=='guest'){
    const guest=await User.findOne({_id:profileId,accountType:'guest',isActive:true}).select('profile');
    if(guest&&await hasConversationMessages(String(req.userId),profileId)){
      const settings:any=await getGuestSettings();
      const activeSession=await Session.findOne({userId:profileId,expiresAt:{$gt:new Date()}}).select('_id');
      if(settings?.guestEnabled&&settings?.permissions?.chat===true&&activeSession)user=guest;
    }
  }
  if(!user)return res.status(404).json({error:'Profile not found'});
  if(user.accountType!=='guest'&&!await canViewProfile(req.userId,user))return res.status(404).json({error:'Profile not found'});
  if(req.accountType==='guest'){
    const settings:any=await getGuestSettings();
    if(!await consumeGuestProfiles(req.userId!,1,Number(settings.maxProfilesPerDay)||0))return res.status(429).json({error:'Daily Guest profile viewing limit reached'});
  }else if(user.accountType!=='guest'&&user.profile?.allowProfileVisits!==false){
    await recordProfileVisit(String(req.userId),String(user._id));
  }
  res.json({profile:publicProfile(user)});
});


const ChatGroupSchema=new Schema({
  name:{type:String,required:true,trim:true,minlength:3,maxlength:80},
  ownerId:{type:Schema.Types.ObjectId,required:true,index:true},
  memberIds:{type:[Schema.Types.ObjectId],required:true},
  lastMessageAt:{type:Date,default:Date.now,index:true}
},{timestamps:true,collection:'discoverchatgroups'});
ChatGroupSchema.index({memberIds:1,lastMessageAt:-1});
const ChatGroup=mongoose.models.DiscoverChatGroup||mongoose.model('DiscoverChatGroup',ChatGroupSchema);
const GroupMessageSchema=new Schema({
  groupId:{type:Schema.Types.ObjectId,required:true,index:true},
  senderId:{type:Schema.Types.ObjectId,required:true,index:true},
  text:{type:String,required:true,maxlength:2000}
},{timestamps:true,collection:'discovergroupmessages'});
GroupMessageSchema.index({groupId:1,createdAt:-1,_id:-1});
const GroupMessage=mongoose.models.DiscoverGroupMessage||mongoose.model('DiscoverGroupMessage',GroupMessageSchema);

function parsePublicUserId(value:string){
  const normalized=String(value||'').trim().toUpperCase();
  const raw=normalized.startsWith('DC')?normalized.slice(2):normalized;
  return /^[A-F0-9]{24}$/.test(raw)?raw:'';
}
async function getGroupMembers(group:any){
  const users=await User.find({_id:{$in:group.memberIds},accountType:'user',isActive:true}).select('_id profile verification').lean();
  return users.map((user:any)=>({id:String(user._id),publicId:'DC'+String(user._id).toUpperCase(),displayName:user.profile?.displayName||'Discover member',avatarUrl:user.profile?.avatarUrl||'',verified:user.verification?.status==='verified'}));
}
app.post('/api/chat/groups',auth,guestPermission('chat'),async(req:AuthedRequest,res)=>{
  if(req.accountType!=='user')return res.status(403).json({error:'Only full user accounts can create groups'});
  const name=String(req.body?.name||'').trim();
  if(name.length<3||name.length>80)return res.status(400).json({error:'Group name must be 3–80 characters'});
  const requested=Array.isArray(req.body?.memberIds)?req.body.memberIds:[];
  if(requested.length>49)return res.status(400).json({error:'A group can contain at most 50 members'});
  const parsedIds=requested.map((v:any)=>parsePublicUserId(String(v)));
  if(parsedIds.some((id:string)=>!id))return res.status(400).json({error:'Enter valid Discover User IDs (DC followed by 24 hex characters)'});
  const ids=Array.from(new Set([String(req.userId),...parsedIds]));
  if(ids.length>50)return res.status(400).json({error:'A group can contain at most 50 members'});
  const users=await User.find({_id:{$in:ids},accountType:'user',isActive:true,'profile.isComplete':true}).select('_id').lean();
  if(users.length!==ids.length)return res.status(400).json({error:'One or more members are unavailable'});
  const blocked=await DiscoverBlock.exists({$or:ids.filter(id=>id!==String(req.userId)).map(id=>({blockerId:req.userId,blockedId:id})).concat(ids.filter(id=>id!==String(req.userId)).map(id=>({blockerId:id,blockedId:req.userId})))});
  if(blocked)return res.status(403).json({error:'A group cannot be created because a block relationship exists with an invited member'});
  const group=await ChatGroup.create({name,ownerId:req.userId,memberIds:ids});
  return res.status(201).json({group:{id:String(group._id),name:group.name,ownerId:String(group.ownerId),memberIds:ids,members:await getGroupMembers(group),lastMessageAt:group.lastMessageAt,createdAt:group.createdAt}});
});
app.get('/api/chat/groups',auth,guestPermission('chat'),async(req:AuthedRequest,res)=>{
  if(req.accountType!=='user')return res.status(403).json({error:'Group chat is available to full user accounts only'});
  const groups=await ChatGroup.find({memberIds:req.userId}).sort({lastMessageAt:-1,updatedAt:-1}).limit(100).lean();
  const result=await Promise.all(groups.map(async(group:any)=>{
    const last:any=await GroupMessage.findOne({groupId:group._id}).sort({createdAt:-1,_id:-1}).lean();
    return {id:String(group._id),name:group.name,ownerId:String(group.ownerId),memberIds:group.memberIds.map(String),members:await getGroupMembers(group),lastMessage:last?{text:last.text,senderId:String(last.senderId),createdAt:last.createdAt}:null,lastMessageAt:group.lastMessageAt};
  }));
  return res.json({groups:result});
});
app.get('/api/chat/groups/:id/messages',auth,guestPermission('chat'),async(req:AuthedRequest,res)=>{
  if(req.accountType!=='user')return res.status(403).json({error:'Group chat is available to full user accounts only'});
  const id=String(req.params.id||'');
  if(!Types.ObjectId.isValid(id))return res.status(400).json({error:'Invalid group'});
  const group:any=await ChatGroup.findOne({_id:id,memberIds:req.userId}).lean();
  if(!group)return res.status(404).json({error:'Group not found'});
  const limit=Math.max(1,Math.min(100,Number(req.query.limit)||50));
  const before=String(req.query.before||'');
  const filter:any={groupId:id};
  if(before&&Types.ObjectId.isValid(before)){const cursor:any=await GroupMessage.findById(before).select('createdAt');if(cursor)filter.createdAt={$lt:cursor.createdAt};}
  const rows=await GroupMessage.find(filter).sort({createdAt:-1,_id:-1}).limit(limit).lean();
  return res.json({messages:rows.reverse().map((m:any)=>({id:String(m._id),groupId:String(m.groupId),senderId:String(m.senderId),text:m.text,createdAt:m.createdAt}))});
});
app.post('/api/chat/groups/:id/members',auth,guestPermission('chat'),async(req:AuthedRequest,res)=>{
  if(req.accountType!=='user')return res.status(403).json({error:'Only full user accounts can manage group membership'});
  const id=String(req.params.id||''),raw=Array.isArray(req.body?.memberIds)?req.body.memberIds:[];
  if(!Types.ObjectId.isValid(id)||!raw.length||raw.length>49)return res.status(400).json({error:'Choose 1–49 valid members'});
  const group:any=await ChatGroup.findOne({_id:id,ownerId:req.userId});
  if(!group)return res.status(404).json({error:'Group not found or only the owner can add members'});
  const ids=Array.from(new Set(raw.map((v:any)=>parsePublicUserId(String(v))).filter(Boolean))).filter(x=>!group.memberIds.some((m:any)=>String(m)===x));
  if(ids.length!==new Set(raw).size)return res.status(400).json({error:'Enter valid new Discover User IDs'});
  if(group.memberIds.length+ids.length>50)return res.status(400).json({error:'A group can contain at most 50 members'});
  const users=await User.find({_id:{$in:ids},accountType:'user',isActive:true,'profile.isComplete':true}).select('_id').lean();
  if(users.length!==ids.length)return res.status(400).json({error:'One or more members are unavailable'});
  const all=[...group.memberIds.map((v:any)=>String(v)),...ids];
  const blocked=await DiscoverBlock.exists({$or:all.flatMap((a,i)=>all.slice(i+1).flatMap(b=>[{blockerId:a,blockedId:b},{blockerId:b,blockedId:a}]))});
  if(blocked)return res.status(403).json({error:'A block relationship exists between group members'});
  group.memberIds=all;await group.save();
  const updated=await getGroupMembers(group);
  for(const memberId of all)sendUser(memberId,{type:'group:updated',group:{id:String(group._id),name:group.name,ownerId:String(group.ownerId),memberIds:all,members:updated,lastMessageAt:group.lastMessageAt}});
  return res.json({group:{id:String(group._id),name:group.name,ownerId:String(group.ownerId),memberIds:all,members:updated,lastMessageAt:group.lastMessageAt}});
});

// Direct and group chat messages are persisted in MongoDB with separate retention rules.
const DirectMessageSchema=new Schema({
  senderId:{type:Schema.Types.ObjectId,required:true,index:true},
  recipientId:{type:Schema.Types.ObjectId,required:true,index:true},
  text:{type:String,required:true,maxlength:2000},
  seenAt:{type:Date,default:null},
  expiresAt:{type:Date,default:null}
},{timestamps:true,collection:'discoverchatmessages'});
DirectMessageSchema.index({senderId:1,recipientId:1,createdAt:1});
DirectMessageSchema.index({expiresAt:1},{expireAfterSeconds:0,sparse:true});
const DirectMessage=mongoose.models.DiscoverDirectMessage||mongoose.model('DiscoverDirectMessage',DirectMessageSchema);
type ChatMessage = {id:string;from:string;to:string;text:string;sentAt:number;seenAt:number|null};
function toChatMessage(message:any):ChatMessage{return{id:String(message._id),from:String(message.senderId),to:String(message.recipientId),text:message.text,sentAt:new Date(message.createdAt).getTime(),seenAt:message.seenAt?new Date(message.seenAt).getTime():null};}
async function hasConversationMessages(a:string,b:string){return !!(await DirectMessage.exists({$or:[{senderId:a,recipientId:b},{senderId:b,recipientId:a}]}));}
const socketsByUser = new Map<string, Set<WebSocket>>();
const guestSocketUsers = new WeakSet<WebSocket>();

setAdminUserDeletionHook(userId=>{
  const deletedId=new Types.ObjectId(userId);
  void (async()=>{
    const owned=await ChatGroup.find({ownerId:deletedId}).select('_id').lean();
    const ownedIds=owned.map((group:any)=>group._id);
    if(ownedIds.length)await GroupMessage.deleteMany({groupId:{$in:ownedIds}});
    await ChatGroup.deleteMany({ownerId:deletedId});
    await DirectMessage.deleteMany({$or:[{senderId:deletedId},{recipientId:deletedId}]});
    await ChatGroup.updateMany({memberIds:deletedId},{$pull:{memberIds:deletedId}});
    await GroupMessage.deleteMany({senderId:deletedId});
  })().catch(error=>console.error('[GROUP CHAT ACCOUNT CLEANUP ERROR]',error));
  const sockets=socketsByUser.get(userId);
  if(sockets){
    for(const ws of sockets)ws.close(4403,'Account deleted');
    socketsByUser.delete(userId);
  }
});
async function cleanupExpiredGuestAccounts(){
  const expired:any[]=await User.find({accountType:'guest',guestExpiresAt:{$ne:null,$lte:new Date()}}).select('_id profile.avatarUrl').lean();
  for(const guest of expired){
    const userId=String(guest._id);
    await Session.deleteMany({userId:guest._id});
    await GuestUsage.deleteMany({userId:guest._id});
    await User.deleteOne({_id:guest._id,accountType:'guest',guestExpiresAt:{$lte:new Date()}});
    await DirectMessage.deleteMany({$or:[{senderId:guest._id},{recipientId:guest._id}]});
    const sockets=socketsByUser.get(userId);if(sockets){for(const ws of sockets)ws.close(4403,'Guest session expired');socketsByUser.delete(userId);}
    const avatar=String(guest.profile?.avatarUrl||'');
    const match=avatar.match(/^\/api\/uploads\/([a-f0-9]{32}\.(?:jpg|png|webp))$/i);
    if(match)await unlink(uploadDir+'/'+match[1]).catch(()=>undefined);
  }
}
setInterval(()=>{void cleanupExpiredGuestAccounts().catch(error=>console.error('[GUEST CLEANUP ERROR]',error));},60_000).unref();

const MAX_MESSAGES_TOTAL = 20000;
const MAX_MESSAGES_PER_CONVERSATION = 500;
const MESSAGE_TTL_MS = 24 * 60 * 60 * 1000;

function sendSocket(ws: WebSocket, data: unknown) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}

function sendUser(userId: string, data: unknown) {
  for (const ws of socketsByUser.get(userId) || []) {
    if(guestSocketUsers.has(ws)){
      void (async()=>{
        const settings:any=await getGuestSettings();
        const active=await Session.findOne({userId:new Types.ObjectId(userId),expiresAt:{$gt:new Date()}}).select('_id');
        if(!active||!settings?.guestEnabled||settings?.permissions?.chat!==true){ws.close(4403,'Guest chat is disabled or expired');return;}
        sendSocket(ws,data);
      })().catch(()=>ws.close(1011,'Guest session validation failed'));
    }else sendSocket(ws,data);
  }
}

async function cleanupExpiredMessages() {
  await DirectMessage.deleteMany({expiresAt:{$ne:null,$lte:new Date()}});
}
setInterval(()=>{void cleanupExpiredMessages().catch(error=>console.error('[DIRECT MESSAGE CLEANUP ERROR]',error));},60_000).unref();
async function allMessagesFor(userId:string):Promise<ChatMessage[]>{
  await cleanupExpiredMessages();
  const messages=await DirectMessage.find({$or:[{senderId:userId},{recipientId:userId}]}).sort({createdAt:1,_id:1}).limit(MAX_MESSAGES_TOTAL).lean();
  return messages.map(toChatMessage);
}

const httpServer = createServer(app);
const chatWss = new WebSocketServer({noServer: true});

httpServer.on('upgrade', (request, socket, head) => {
  let pathname = '';
  try {
    pathname = new URL(request.url || '/', 'http://localhost').pathname;
  } catch {
    socket.destroy();
    return;
  }
  if (pathname !== '/api/chat') {
    socket.destroy();
    return;
  }
  chatWss.handleUpgrade(request, socket, head, ws => {
    chatWss.emit('connection', ws, request);
  });
});

chatWss.on('connection', ws => {
  let userId = '';
  let authenticated = false;
  let isGuest = false;
  let messageCount = 0;
  let windowStart = Date.now();

  const authTimeout = setTimeout(() => {
    if (!authenticated) ws.close(4401, 'Authentication required');
  }, 10000);

  ws.on('message', async raw => {
    try {
      const data = JSON.parse(raw.toString());

      if (!authenticated) {
        if (data.type !== 'auth' || typeof data.token !== 'string' || data.token.length > 256) {
          ws.close(4401, 'Invalid authentication');
          return;
        }
        const platform:any=await getPlatformSettings();
        if(platform.maintenanceMode||platform.chatEnabled!==true){ws.close(1013,platform.maintenanceMode?(platform.maintenanceMessage||'Discover is under maintenance'):'Chat is disabled by Admin');return;}
        const session = await Session.findOne({
          tokenHash: tokenHash(data.token),
          expiresAt: {$gt: new Date()}
        }).select('userId expiresAt');

        if (!session) {
          ws.close(4401, 'Session expired');
          return;
        }

        const account = await User.findById(session.userId).select('_id isActive accountType');
        const accountType=String(account?.accountType||'user');
        if (!account || !account.isActive || !['user','guest'].includes(accountType)) {
          ws.close(4403, 'Account unavailable');
          return;
        }
        if(accountType==='guest'){
          const settings:any=await getGuestSettings();
          if(!settings?.guestEnabled||settings?.permissions?.chat!==true){ws.close(4403,'Guest chat is disabled');return;}
          if(!await consumeGuestRequest(session.userId,Number(settings.maxRequestsPerMinute)||0)){ws.close(4429,'Guest request limit reached');return;}
          isGuest=true;
          guestSocketUsers.add(ws);
        }

        authenticated = true;
        userId = String(session.userId);
        clearTimeout(authTimeout);

        if (!socketsByUser.has(userId)) socketsByUser.set(userId, new Set());
        socketsByUser.get(userId)!.add(ws);

        sendSocket(ws, {type: 'ready', userId});
        sendSocket(ws, {type: 'history', messages: await allMessagesFor(userId)});
        return;
      }

      if(isGuest){
        const activeSession=await Session.findOne({userId:new Types.ObjectId(userId),expiresAt:{$gt:new Date()}}).select('_id');
        const settings:any=await getGuestSettings();
        if(!activeSession){ws.close(4401,'Guest session expired');return;}
        if(!settings?.guestEnabled||settings?.permissions?.chat!==true){ws.close(4403,'Guest chat is disabled');return;}
        if(!await consumeGuestRequest(new Types.ObjectId(userId),Number(settings.maxRequestsPerMinute)||0)){
          sendSocket(ws,{type:'error',error:'Guest request limit reached. Try again shortly.'});return;
        }
      }


      if (['call:start','call:accept','call:reject','call:cancel','call:end','call:signal'].includes(String(data.type))) {
        if(isGuest){sendSocket(ws,{type:'call:error',error:'Guest accounts cannot make or receive calls'});return;}
        const platform:any=await getPlatformSettings();
        if(platform.maintenanceMode||platform.chatEnabled!==true){sendSocket(ws,{type:'call:error',error:'Calling is currently disabled'});return;}
        if(data.type==='call:start'){
          const peerId=String(data.peerId||''),kind=data.kind==='video'?'video':data.kind==='audio'?'audio':'';
          if(!Types.ObjectId.isValid(peerId)||peerId===userId||!kind){sendSocket(ws,{type:'call:error',error:'Invalid call recipient or type'});return;}
          const blocked=await DiscoverBlock.exists({$or:[{blockerId:userId,blockedId:peerId},{blockerId:peerId,blockedId:userId}]});
          if(blocked){sendSocket(ws,{type:'call:error',error:'Calling is unavailable because one account has blocked the other'});return;}
          const [caller,recipient]=await Promise.all([User.findOne({_id:userId,accountType:'user',isActive:true}).select('_id coinBalance'),User.findOne({_id:peerId,accountType:'user',isActive:true,'profile.isComplete':true}).select('_id profile.audioCallRate profile.videoCallRate')]);
          if(!caller||!recipient){sendSocket(ws,{type:'call:error',error:'User not found or unavailable'});return;}
          const recipientProfile:any=(recipient as any).profile||{};const rate=Number(kind==='audio'?recipientProfile.audioCallRate:recipientProfile.videoCallRate);
          if(!Number.isInteger(rate)||rate<0||rate>10000){sendSocket(ws,{type:'call:error',error:'Recipient call rate is invalid'});return;}
          const active=await CallSession.exists({status:{$in:['ringing','active']},$or:[{callerId:userId},{recipientId:userId},{callerId:peerId},{recipientId:peerId}]});
          if(active){sendSocket(ws,{type:'call:error',error:'One of the users is already in a call'});return;}
          const call=await CallSession.create({callerId:userId,recipientId:peerId,kind,ratePerMinute:rate,status:'ringing'});
          sendUser(peerId,{type:'call:incoming',callId:String(call._id),callerId:userId,kind,ratePerMinute:rate,createdAt:call.createdAt});
          sendSocket(ws,{type:'call:ringing',callId:String(call._id),peerId,kind,ratePerMinute:rate});return;
        }
        const callId=String(data.callId||'');
        if(!Types.ObjectId.isValid(callId)){sendSocket(ws,{type:'call:error',error:'Invalid call session'});return;}
        const call:any=await CallSession.findById(callId);
        if(!call||![String(call.callerId),String(call.recipientId)].includes(userId)){sendSocket(ws,{type:'call:error',error:'Call session not found'});return;}
        const peerId=String(call.callerId)===userId?String(call.recipientId):String(call.callerId);
        if(data.type==='call:accept'){
          if(String(call.recipientId)!==userId||call.status!=='ringing'){sendSocket(ws,{type:'call:error',error:'This call cannot be accepted'});return;}
          const updated=await CallSession.findOneAndUpdate({_id:call._id,status:'ringing'},{$set:{status:'active',startedAt:new Date()}},{new:true});
          if(!updated){sendSocket(ws,{type:'call:error',error:'Call is no longer available'});return;}
          const event={type:'call:accepted',callId,startedAt:updated.startedAt,ratePerMinute:updated.ratePerMinute};
          sendUser(peerId,event);sendSocket(ws,event);return;
        }
        if(data.type==='call:signal'){
          if(call.status!=='active'||!data.signal||typeof data.signal!=='object'||JSON.stringify(data.signal).length>16000){sendSocket(ws,{type:'call:error',error:'Invalid or inactive call signal'});return;}
          sendUser(peerId,{type:'call:signal',callId,from:userId,signal:data.signal});return;
        }
        if(data.type==='call:reject'||data.type==='call:cancel'){
          const permitted=data.type==='call:reject'?String(call.recipientId)===userId:String(call.callerId)===userId;
          if(!permitted||call.status!=='ringing'){sendSocket(ws,{type:'call:error',error:'This call cannot be changed'});return;}
          const status=data.type==='call:reject'?'rejected':'cancelled';
          const updated=await CallSession.findOneAndUpdate({_id:call._id,status:'ringing'},{$set:{status,endedAt:new Date(),endReason:status}},{new:true});
          if(updated){const event={type:'call:finished',callId,status,chargedCoins:0,billedMinutes:0};sendUser(peerId,event);sendSocket(ws,event);}return;
        }
        if(data.type==='call:end'){
          if(call.status!=='active'){sendSocket(ws,{type:'call:error',error:'Call is not active'});return;}
          const endedAt=new Date(),billedMinutes=call.ratePerMinute>0?Math.max(1,Math.ceil((endedAt.getTime()-new Date(call.startedAt).getTime())/60000)):0;
          const chargedCoins=billedMinutes*Number(call.ratePerMinute||0);
          const updated=await CallSession.findOneAndUpdate({_id:call._id,status:'active'},{$set:{status:'ended',endedAt,billedMinutes,chargedCoins,endReason:'ended'}},{new:true});
          if(!updated){sendSocket(ws,{type:'call:error',error:'Call has already ended'});return;}
          if(chargedCoins>0){
            const debit=await User.findOneAndUpdate({_id:call.callerId,coinBalance:{$gte:chargedCoins}},{$inc:{coinBalance:-chargedCoins}},{new:true}).select('coinBalance');
            if(!debit){await CallSession.updateOne({_id:call._id},{$set:{status:'expired',chargedCoins:0,billedMinutes:0,endReason:'insufficient_balance'}});const event={type:'call:finished',callId,status:'expired',chargedCoins:0,billedMinutes:0,error:'Caller had insufficient coins to settle'};sendUser(peerId,event);sendSocket(ws,event);return;}
            try{await CoinTransaction.create({userId:call.callerId,amount:-chargedCoins,balanceAfter:Number(debit.coinBalance||0),type:'call_charge',reason:call.kind+' call · '+billedMinutes+' minute(s)',source:'call',actorType:'system',actorId:'system',idempotencyKey:'call:'+String(call._id),status:'completed'});}
            catch(error:any){await User.updateOne({_id:call.callerId},{$inc:{coinBalance:chargedCoins}});await CallSession.updateOne({_id:call._id},{$set:{status:'expired',chargedCoins:0,billedMinutes:0,endReason:'settlement_failed'}});if(error?.code!==11000)throw error;}
          }
          const event={type:'call:finished',callId,status:'ended',billedMinutes,chargedCoins,ratePerMinute:call.ratePerMinute,endedAt};
          sendUser(peerId,event);sendSocket(ws,event);return;
        }
      }

      if(data.type==='group:open'){
        if(isGuest){sendSocket(ws,{type:'error',error:'Group chat is available to full user accounts only'});return;}
        const groupId=String(data.groupId||'');
        if(!Types.ObjectId.isValid(groupId)){sendSocket(ws,{type:'error',error:'Invalid group'});return;}
        const group:any=await ChatGroup.findOne({_id:groupId,memberIds:userId}).lean();
        if(!group){sendSocket(ws,{type:'error',error:'Group not found'});return;}
        const rows=await GroupMessage.find({groupId}).sort({createdAt:-1,_id:-1}).limit(100).lean();
        sendSocket(ws,{type:'group:history',groupId,messages:rows.reverse().map((m:any)=>({id:String(m._id),groupId:String(m.groupId),senderId:String(m.senderId),text:m.text,createdAt:m.createdAt}))});
        return;
      }

      if(data.type==='group:send'){
        if(isGuest){sendSocket(ws,{type:'error',error:'Group chat is available to full user accounts only'});return;}
        const groupId=String(data.groupId||''),textValue=typeof data.text==='string'?data.text.trim():'';
        if(!Types.ObjectId.isValid(groupId)||!textValue||textValue.length>2000){sendSocket(ws,{type:'error',error:'Choose a group and enter a message of 1–2000 characters'});return;}
        const now=Date.now();
        if(now-windowStart>=60000){windowStart=now;messageCount=0;}
        messageCount++;
        if(messageCount>60){sendSocket(ws,{type:'error',error:'Message rate limit reached. Try again shortly.'});return;}
        const group:any=await ChatGroup.findOne({_id:groupId,memberIds:userId});
        if(!group){sendSocket(ws,{type:'error',error:'Group not found'});return;}
        const message:any=await GroupMessage.create({groupId,senderId:userId,text:textValue});
        group.lastMessageAt=message.createdAt||new Date();await group.save();
        const event={type:'group:message',message:{id:String(message._id),groupId,senderId:userId,text:message.text,createdAt:message.createdAt}};
        for(const memberId of group.memberIds)sendUser(String(memberId),event);
        return;
      }

      if (data.type === 'open') {
        const peerId = String(data.peerId || '');

        if (!Types.ObjectId.isValid(peerId) || peerId === userId) {
          sendSocket(ws, {type: 'error', error: 'Invalid conversation'});
          return;
        }

        const blockedPeer=await DiscoverBlock.exists({$or:[{blockerId:userId,blockedId:peerId},{blockerId:peerId,blockedId:userId}]});
        if(blockedPeer){sendSocket(ws,{type:'error',error:'This conversation is unavailable because one account has blocked the other'});return;}
        let peer:any=null;
        if(isGuest){
          peer=await User.findOne({$and:[publicUserFilter(),{_id:peerId,isActive:true,'profile.isComplete':true}]}).select('_id');
        }else{
          const guestPeer=await User.findOne({_id:peerId,accountType:'guest',isActive:true}).select('_id');
          if(guestPeer){
            const settings:any=await getGuestSettings();
            const activeGuestSession=await Session.findOne({userId:guestPeer._id,expiresAt:{$gt:new Date()}}).select('_id');
            if(settings?.guestEnabled&&settings?.permissions?.chat===true&&activeGuestSession&&await hasConversationMessages(userId,peerId))peer=guestPeer;
          }else peer=await User.findOne({$and:[publicUserFilter(),{_id:peerId,isActive:true,'profile.isComplete':true}]}).select('_id');
        }

        if (!peer) {
          sendSocket(ws, {type: 'error', error: 'Profile not found'});
          return;
        }

        await cleanupExpiredMessages();
        const now=new Date();
        const unread=await DirectMessage.find({senderId:peerId,recipientId:userId,seenAt:null}).select('_id').lean();
        if(unread.length){
          await DirectMessage.updateMany({senderId:peerId,recipientId:userId,seenAt:null},{$set:{seenAt:now,expiresAt:new Date(now.getTime()+MESSAGE_TTL_MS)}});
          for(const item of unread){
            const event={type:'seen',messageId:String(item._id),seenAt:now.getTime()};
            sendUser(peerId,event);sendUser(userId,event);
          }
        }
        const rows=await DirectMessage.find({$or:[{senderId:userId,recipientId:peerId},{senderId:peerId,recipientId:userId}]}).sort({createdAt:1,_id:1}).limit(MAX_MESSAGES_PER_CONVERSATION).lean();
        sendSocket(ws,{type:'conversation',peerId,messages:rows.map(toChatMessage)});
        return;
      }

      if (data.type === 'send') {
        const now = Date.now();
        if (now - windowStart >= 60000) {
          windowStart = now;
          messageCount = 0;
        }
        messageCount++;
        if (!isGuest && messageCount > 60) {
          sendSocket(ws, {type: 'error', error: 'Message rate limit reached. Try again shortly.'});
          return;
        }

        const to = String(data.to || '');
        const text = typeof data.text === 'string' ? data.text.trim() : '';

        if (!Types.ObjectId.isValid(to) || to === userId) {
          sendSocket(ws, {type: 'error', error: 'Invalid recipient'});
          return;
        }
        if (!text || text.length > 2000) {
          sendSocket(ws, {type: 'error', error: 'Message must be 1–2000 characters'});
          return;
        }

        const blockedRecipient=await DiscoverBlock.exists({$or:[{blockerId:userId,blockedId:to},{blockerId:to,blockedId:userId}]});
        if(blockedRecipient){sendSocket(ws,{type:'error',error:'You cannot message this user because one account has blocked the other'});return;}
        let recipient:any=await User.findOne({$and:[publicUserFilter(),{_id:to,isActive:true,'profile.isComplete':true}]}).select('_id accountType');
        if(!recipient){
          const guestRecipient=await User.findOne({_id:to,accountType:'guest',isActive:true}).select('_id');
          if(guestRecipient){
            const settings:any=await getGuestSettings();
            const activeGuestSession=await Session.findOne({userId:guestRecipient._id,expiresAt:{$gt:new Date()}}).select('_id');
            if(settings?.guestEnabled&&settings?.permissions?.chat===true&&activeGuestSession&&await hasConversationMessages(userId,to))recipient=guestRecipient;
          }
        }

        if (!recipient) {
          sendSocket(ws, {type: 'error', error: 'Recipient not found'});
          return;
        }
        if(isGuest){
          const settings:any=await getGuestSettings();
          if(!await consumeGuestMessage(new Types.ObjectId(userId),Number(settings.maxMessagesPerMinute)||0,Number(settings.maxMessagesPerDay)||0)){
            sendSocket(ws,{type:'error',error:'Guest message limit reached. Try again later.'});return;
          }
        }

        await cleanupExpiredMessages();
        const pairFilter={$or:[{senderId:userId,recipientId:to},{senderId:to,recipientId:userId}]};
        const [totalMessages,conversationCount]=await Promise.all([DirectMessage.countDocuments(),DirectMessage.countDocuments(pairFilter)]);
        if(totalMessages>=MAX_MESSAGES_TOTAL||conversationCount>=MAX_MESSAGES_PER_CONVERSATION){
          sendSocket(ws,{type:'error',error:'Chat is temporarily full. Try again later.'});return;
        }
        const stored=await DirectMessage.create({senderId:userId,recipientId:to,text});
        const message=toChatMessage(stored);
        sendUser(userId,{type:'message',message});
        sendUser(to,{type:'message',message});
        return;
      }

      if (data.type === 'seen' && typeof data.messageId === 'string') {
        await cleanupExpiredMessages();
        if(Types.ObjectId.isValid(data.messageId)){
          const seenAt=new Date();
          const message:any=await DirectMessage.findOneAndUpdate({_id:data.messageId,recipientId:userId,seenAt:null},{$set:{seenAt,expiresAt:new Date(seenAt.getTime()+MESSAGE_TTL_MS)}},{new:true}).lean();
          if(message){
            const event={type:'seen',messageId:String(message._id),seenAt:seenAt.getTime()};
            sendUser(String(message.senderId),event);sendUser(userId,event);
          }
        }
      }
    } catch {
      sendSocket(ws, {type: 'error', error: 'Invalid chat request'});
    }
  });

  ws.on('close', () => {
    clearTimeout(authTimeout);
    if (!userId) return;
    const sockets = socketsByUser.get(userId);
    sockets?.delete(ws);
    if (sockets?.size === 0) socketsByUser.delete(userId);
  });
});

const port=Number(process.env.PORT||5000);
async function start(){
  const uri=process.env.MONGODB_URI;
  if(!uri){console.error('MONGODB_URI is required');process.exit(1);}
  try{
    await mongoose.connect(uri);
    await cleanupExpiredGuestAccounts().catch(error=>console.error('[GUEST CLEANUP ERROR]',error));
    console.log('MongoDB connected');
    httpServer.listen(port,'0.0.0.0',()=>console.log(`discover API and chat listening on ${port}`));
  }catch(error){
    console.error('MongoDB connection failed:',error);
    process.exit(1);
  }
}
mongoose.connection.on('error',error=>console.error('[MONGODB CONNECTION ERROR]',error));
mongoose.connection.on('disconnected',()=>console.error('[MONGODB DISCONNECTED]'));
let shutdownPromise:Promise<void>|null=null;
async function shutdown(signal:string){
 if(shutdownPromise)return shutdownPromise;
 shutdownPromise=(async()=>{
  console.log('[SHUTDOWN]',signal);
  const forceTimer=setTimeout(()=>{console.error('[SHUTDOWN TIMEOUT]');process.exit(1);},15000);forceTimer.unref();
  chatWss.clients.forEach(client=>{try{client.close(1001,'Server shutting down');}catch{}});
  await new Promise<void>(resolve=>{if(!httpServer.listening){resolve();return;}httpServer.close(()=>resolve());});
  await new Promise<void>(resolve=>{try{chatWss.close(()=>resolve());}catch{resolve();}});
  await mongoose.disconnect();
  clearTimeout(forceTimer);
  console.log('[SHUTDOWN COMPLETE]');
 })();
 return shutdownPromise;
}
for(const signal of ['SIGTERM','SIGINT'] as const){
 process.on(signal,()=>{void shutdown(signal).then(()=>process.exit(0)).catch(error=>{console.error('[SHUTDOWN ERROR]',error);process.exit(1);});});
}
process.on('unhandledRejection',reason=>console.error('[UNHANDLED REJECTION]',reason));
process.on('uncaughtException',error=>{console.error('[UNCAUGHT EXCEPTION]',error);void shutdown('uncaughtException').finally(()=>process.exit(1));});
httpServer.on('error',error=>console.error('[HTTP SERVER ERROR]',error));
start();
