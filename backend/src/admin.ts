import {Router,Request,Response,NextFunction} from 'express';
import mongoose,{Schema} from 'mongoose';
import {decryptPayoutAccount,payoutEncryptionConfigured} from './secure.js';
import {liveKitConfigured,removeLiveKitParticipant,terminateLiveKitRoom} from './livekit.js';
import {unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash,randomBytes,timingSafeEqual,scrypt as scryptCallback} from 'node:crypto';
import {promisify} from 'node:util';

const router=Router();
let onUserDeleted:((userId:string)=>void)|null=null;
export function setAdminUserDeletionHook(hook:(userId:string)=>void){onUserDeleted=hook;}
const AdminSession=mongoose.models.DiscoverAdminSession||mongoose.model('DiscoverAdminSession',new Schema({
  tokenHash:{type:String,required:true,unique:true},
  expiresAt:{type:Date,required:true,expires:0}
},{timestamps:true}));
function userModel(){return mongoose.models.User||mongoose.model('User',new Schema({}, {strict:false,collection:'users'}));}
const scrypt=promisify(scryptCallback);
const Staff=mongoose.models.DiscoverStaff||mongoose.model('DiscoverStaff',new Schema({
  name:{type:String,required:true,trim:true,maxlength:100},
  email:{type:String,required:true,unique:true,lowercase:true,trim:true},
  passwordHash:{type:String,required:true},
  permissions:{type:[String],default:[]},
  isActive:{type:Boolean,default:true}
},{timestamps:true,collection:'discoverstaff'}));
const StaffSession=mongoose.models.DiscoverStaffSession||mongoose.model('DiscoverStaffSession',new Schema({
  staffId:{type:Schema.Types.ObjectId,required:true,index:true},
  tokenHash:{type:String,required:true,unique:true},
  expiresAt:{type:Date,required:true,expires:0}
},{timestamps:true,collection:'discoverstaffsessions'}));







const CatalogListingSchema=new Schema({title:{type:String,required:true,trim:true,minlength:3,maxlength:100},slug:{type:String,required:true,unique:true,lowercase:true,trim:true},description:{type:String,required:true,trim:true,maxlength:2000},category:{type:String,enum:['app','website','tool'],required:true,index:true},targetUrl:{type:String,required:true,maxlength:2048},imageUrl:{type:String,default:'',maxlength:2048},tags:{type:[String],default:[]},active:{type:Boolean,default:true,index:true},sortOrder:{type:Number,default:0}},{timestamps:true,collection:'discovercataloglistings'});CatalogListingSchema.index({active:1,category:1,sortOrder:1,createdAt:-1});const CatalogListing=mongoose.models.DiscoverCatalogListing||mongoose.model('DiscoverCatalogListing',CatalogListingSchema);
const AdCampaignSchema=new Schema({title:{type:String,required:true,trim:true,maxlength:100},body:{type:String,default:'',maxlength:500},imageUrl:{type:String,default:'',maxlength:2048},targetUrl:{type:String,required:true,maxlength:2048},placement:{type:String,enum:['discover','sidebar','wallet'],default:'discover'},active:{type:Boolean,default:true},priority:{type:Number,default:0},startsAt:{type:Date,default:null},endsAt:{type:Date,default:null},impressions:{type:Number,default:0},clicks:{type:Number,default:0}},{timestamps:true,collection:'discoveradcampaigns'});
const AdCampaign=mongoose.models.DiscoverAdCampaign||mongoose.model('DiscoverAdCampaign',AdCampaignSchema);

const PaymentSettingsSchema=new Schema({key:{type:String,default:'global',unique:true},manualBdtEnabled:{type:Boolean,default:false},coinsPerBdt:{type:Number,default:1,min:0.01,max:1000},minimumBdt:{type:Number,default:50,min:1,max:10000000},maximumBdt:{type:Number,default:50000,min:1,max:10000000},methods:{type:[String],default:['bkash','nagad','bank']},instructions:{type:String,default:'',maxlength:2000},binancePayEnabled:{type:Boolean,default:false},binancePayCoinsPerUsdt:{type:Number,default:100,min:0.01,max:1000000},binancePayMinimumUsdt:{type:Number,default:1,min:0.01,max:100000},binancePayMaximumUsdt:{type:Number,default:1000,min:0.01,max:100000},binancePaySupportedCurrencies:{type:[String],default:['USDT','USDC','BNB','BTC']}},{timestamps:true,collection:'discoverpaymentsettings'});
const PaymentSettings=mongoose.models.DiscoverPaymentSettings||mongoose.model('DiscoverPaymentSettings',PaymentSettingsSchema);
export async function getPaymentSettings(){const settings:any=await PaymentSettings.findOneAndUpdate({key:'global'},{$setOnInsert:{key:'global'}},{new:true,upsert:true,setDefaultsOnInsert:true}).lean();return{...settings,manualBdtEnabled:settings.manualBdtEnabled===true,coinsPerBdt:Number(settings.coinsPerBdt??1),minimumBdt:Number(settings.minimumBdt??50),maximumBdt:Number(settings.maximumBdt??50000),methods:Array.isArray(settings.methods)?settings.methods:['bkash','nagad','bank'],instructions:String(settings.instructions||''),binancePayEnabled:settings.binancePayEnabled===true,binancePayCoinsPerUsdt:Number(settings.binancePayCoinsPerUsdt??100),binancePayMinimumUsdt:Number(settings.binancePayMinimumUsdt??1),binancePayMaximumUsdt:Number(settings.binancePayMaximumUsdt??1000),binancePaySupportedCurrencies:Array.isArray(settings.binancePaySupportedCurrencies)?settings.binancePaySupportedCurrencies:['USDT','USDC','BNB','BTC']};}
const RechargeRequest=mongoose.models.DiscoverRechargeRequest||mongoose.model('DiscoverRechargeRequest',new Schema({userId:{type:Schema.Types.ObjectId,required:true,index:true},method:{type:String,required:true},amountBdt:{type:Number,required:true},coinsCredited:{type:Number,default:0},senderAccountEncrypted:{type:String,required:true},transactionReferenceEncrypted:{type:String,required:true},status:{type:String,enum:['pending','approved','rejected'],default:'pending',index:true},reviewNote:{type:String,default:''},reviewedBy:{type:String,default:''},reviewedAt:{type:Date,default:null},idempotencyKey:{type:String,required:true}},{timestamps:true,collection:'discoverrechargerequests'}));
RechargeRequest.schema.index({userId:1,idempotencyKey:1},{unique:true});
RechargeRequest.schema.index({method:1,transactionReference:1},{unique:true});
const AuditLogSchema=new Schema({actorType:{type:String,enum:['admin','staff'],required:true},actorId:{type:String,required:true},action:{type:String,required:true},targetId:{type:String,default:''},statusCode:{type:Number,required:true},details:{type:Schema.Types.Mixed,default:{}}},{timestamps:true,collection:'discoveradminauditlogs'});
const AuditLog=mongoose.models.DiscoverAdminAuditLog||mongoose.model('DiscoverAdminAuditLog',AuditLogSchema);
const PlatformSettingsSchema=new Schema({key:{type:String,default:'global',unique:true},discoverEnabled:{type:Boolean,default:true},randomsEnabled:{type:Boolean,default:true},chatEnabled:{type:Boolean,default:true},walletEnabled:{type:Boolean,default:true},liveEnabled:{type:Boolean,default:false},supportEnabled:{type:Boolean,default:true},maintenanceMode:{type:Boolean,default:false},maintenanceMessage:{type:String,default:'Discover is temporarily under maintenance.',maxlength:300}},{timestamps:true,collection:'discoverplatformsettings'});
const PlatformSettings=mongoose.models.DiscoverPlatformSettings||mongoose.model('DiscoverPlatformSettings',PlatformSettingsSchema);
export async function getPlatformSettings(){return PlatformSettings.findOneAndUpdate({key:'global'},{$setOnInsert:{key:'global'}},{new:true,upsert:true,setDefaultsOnInsert:true}).lean();}

const DiamondTransaction=mongoose.models.DiscoverDiamondTransaction||mongoose.model('DiscoverDiamondTransaction',new Schema({userId:{type:Schema.Types.ObjectId,required:true},amount:{type:Number,required:true},balanceAfter:{type:Number,required:true},type:{type:String,required:true},reason:{type:String,required:true},idempotencyKey:{type:String,required:true},actorType:{type:String,required:true},actorId:{type:String,required:true},status:{type:String,default:'pending'}},{timestamps:true,collection:'discoverdiamondtransactions',strict:false}));
DiamondTransaction.schema.index({userId:1,idempotencyKey:1},{unique:true});
const WithdrawalSettingsSchema=new Schema({key:{type:String,default:'global',unique:true},withdrawalsEnabled:{type:Boolean,default:false},minimumCoins:{type:Number,default:1000,min:1,max:100000000},maximumCoins:{type:Number,default:100000,min:1,max:100000000},feePercent:{type:Number,default:0,min:0,max:30},requireVerifiedProfile:{type:Boolean,default:false},minimumAccountAgeDays:{type:Number,default:0,min:0,max:3650},minimumReferralCount:{type:Number,default:0,min:0,max:1000000}},{timestamps:true,collection:'discoverwithdrawalsettings'});
const WithdrawalSettings=mongoose.models.DiscoverWithdrawalSettings||mongoose.model('DiscoverWithdrawalSettings',WithdrawalSettingsSchema);
const Withdrawal=mongoose.models.DiscoverWithdrawal||mongoose.model('DiscoverWithdrawal',new Schema({userId:{type:Schema.Types.ObjectId,required:true,index:true},amount:{type:Number,required:true},feeCoins:{type:Number,required:true},netCoins:{type:Number,required:true},payoutMethod:{type:String,required:true},payoutAccountEncrypted:{type:String,required:true},status:{type:String,enum:['pending','approved','rejected','paid'],default:'pending',index:true},reviewNote:{type:String,default:''},reviewedBy:{type:String,default:''},reviewedAt:{type:Date,default:null},idempotencyKey:{type:String,required:true}},{timestamps:true,collection:'discoverwithdrawals'}));
export async function getWithdrawalSettings(){return WithdrawalSettings.findOneAndUpdate({key:'global'},{$setOnInsert:{key:'global'}},{new:true,upsert:true,setDefaultsOnInsert:true}).lean();}
Withdrawal.schema.index({userId:1,idempotencyKey:1},{unique:true});
const AgentCommissionTransactionSchema=new Schema({agentId:{type:Schema.Types.ObjectId,required:true,index:true},amount:{type:Number,required:true},balanceAfter:{type:Number,required:true},reason:{type:String,required:true,maxlength:500},idempotencyKey:{type:String,required:true},actorId:{type:String,required:true},source:{type:String,default:'admin_adjustment'},referenceId:{type:String,default:''},status:{type:String,enum:['pending','completed','rejected'],default:'pending'}},{timestamps:true,collection:'discoveragentcommissiontransactions'});
AgentCommissionTransactionSchema.index({agentId:1,idempotencyKey:1},{unique:true});
const AgentCommissionTransaction=mongoose.models.DiscoverAgentCommissionTransaction||mongoose.model('DiscoverAgentCommissionTransaction',AgentCommissionTransactionSchema);
const Agent=mongoose.models.DiscoverAgent||mongoose.model('DiscoverAgent',new Schema({userId:{type:Schema.Types.ObjectId,required:true},status:{type:String,default:'pending'},code:{type:String,unique:true,sparse:true},commissionRate:{type:Number,default:10},applicationMessage:{type:String,default:''},reviewNote:{type:String,default:''},referralCount:{type:Number,default:0},commissionBalance:{type:Number,default:0},commissionAppliedOps:{type:Schema.Types.Mixed,default:{}},approvedAt:{type:Date,default:null}},{timestamps:true,collection:'discoveragents',strict:false}));
const SupportTicket=mongoose.models.DiscoverSupportTicket||mongoose.model('DiscoverSupportTicket',new Schema({userId:{type:Schema.Types.ObjectId,required:true},subject:{type:String,required:true},category:{type:String,default:'general'},status:{type:String,default:'open'},assignedTo:{type:Schema.Types.ObjectId,default:null},lastMessageAt:{type:Date,default:Date.now}},{timestamps:true,collection:'discoversupporttickets',strict:false}));
const SupportMessage=mongoose.models.DiscoverSupportMessage||mongoose.model('DiscoverSupportMessage',new Schema({ticketId:{type:Schema.Types.ObjectId,required:true},senderType:{type:String,required:true},senderId:{type:String,required:true},text:{type:String,required:true},readAt:{type:Date,default:null}},{timestamps:true,collection:'discoversupportmessages',strict:false}));
const DiscoverReport=mongoose.models.DiscoverReport||mongoose.model('DiscoverReport',new Schema({reporterId:{type:Schema.Types.ObjectId,required:true,index:true},targetUserId:{type:Schema.Types.ObjectId,required:true,index:true},reason:{type:String,required:true},details:{type:String,default:''},status:{type:String,enum:['open','reviewing','resolved','dismissed'],default:'open',index:true}},{timestamps:true,collection:'discoverreports'}));
const AdminLiveRoom=mongoose.models.DiscoverLiveRoom||mongoose.model('DiscoverLiveRoom',new Schema({}, {strict:false,collection:'discoverliverooms'}));
const AdminLiveParticipant=mongoose.models.DiscoverLiveParticipant||mongoose.model('DiscoverLiveParticipant',new Schema({}, {strict:false,collection:'discoverliveparticipants'}));
const AdminLiveReport=mongoose.models.DiscoverLiveReport||mongoose.model('DiscoverLiveReport',new Schema({}, {strict:false,collection:'discoverlivereports'}));
const AdminLiveEvent=mongoose.models.DiscoverAdminLiveEvent||mongoose.model('DiscoverAdminLiveEvent',new Schema({}, {strict:false,collection:'discoverliveevents'}));



const GiftSettingsSchema=new Schema({key:{type:String,default:'global',unique:true},recipientDiamondSharePercent:{type:Number,default:0,min:0,max:100}},{timestamps:true,collection:'discovergiftsettings'});
const GiftSettings=mongoose.models.DiscoverGiftSettings||mongoose.model('DiscoverGiftSettings',GiftSettingsSchema);
export async function getGiftSettings(){return GiftSettings.findOneAndUpdate({key:'global'},{$setOnInsert:{key:'global'}},{new:true,upsert:true,setDefaultsOnInsert:true}).lean();}
const GiftCatalogSchema=new Schema({id:{type:String,required:true,unique:true,match:/^[a-z0-9_-]{2,40}$/},name:{type:String,required:true,trim:true,maxlength:50},emoji:{type:String,required:true,trim:true,maxlength:12},coinCost:{type:Number,required:true,min:1,max:1000000},active:{type:Boolean,default:true},sortOrder:{type:Number,default:0}},{timestamps:true,collection:'discovergiftcatalog'});
const GiftCatalog=mongoose.models.DiscoverGiftCatalog||mongoose.model('DiscoverGiftCatalog',GiftCatalogSchema);
const DEFAULT_GIFTS=[{id:'rose',name:'Rose',emoji:'🌹',coinCost:5,sortOrder:1},{id:'heart',name:'Heart',emoji:'💖',coinCost:10,sortOrder:2},{id:'coffee',name:'Coffee',emoji:'☕',coinCost:20,sortOrder:3},{id:'crown',name:'Crown',emoji:'👑',coinCost:100,sortOrder:4},{id:'diamond',name:'Diamond',emoji:'💎',coinCost:500,sortOrder:5}];
async function ensureGiftCatalog(){if(await GiftCatalog.countDocuments()===0){try{await GiftCatalog.insertMany(DEFAULT_GIFTS.map(g=>({...g,active:true})),{ordered:false});}catch{}}}
const GuestSettingsSchema=new Schema({
  key:{type:String,default:'global',unique:true},
  guestEnabled:{type:Boolean,default:false},
  permissions:{
    discover:{type:Boolean,default:false},
    randoms:{type:Boolean,default:false},
    profileViewing:{type:Boolean,default:false},
    search:{type:Boolean,default:false},
    follow:{type:Boolean,default:false},
    chat:{type:Boolean,default:false},
    audioCalls:{type:Boolean,default:false},
    videoCalls:{type:Boolean,default:false},
    liveViewing:{type:Boolean,default:false},
    liveHosting:{type:Boolean,default:false},
    gifts:{type:Boolean,default:false},
    coins:{type:Boolean,default:false},
    profileEditing:{type:Boolean,default:false},
    imageUploads:{type:Boolean,default:false}
  },
  sessionDurationMinutes:{type:Number,default:60,min:5,max:10080},
  maxProfilesPerDay:{type:Number,default:100,min:0,max:100000},
  maxMessagesPerMinute:{type:Number,default:10,min:0,max:1000},
  maxMessagesPerDay:{type:Number,default:100,min:0,max:100000},
  maxRequestsPerMinute:{type:Number,default:60,min:1,max:10000},
  upgradeEnabled:{type:Boolean,default:false}
},{timestamps:true,collection:'discoverguestsettings'});
const GuestSettings=mongoose.models.DiscoverGuestSettings||
  mongoose.model('DiscoverGuestSettings',GuestSettingsSchema);

export async function getGuestSettings(){
  return GuestSettings.findOneAndUpdate(
    {key:'global'},
    {$setOnInsert:{key:'global'}},
    {new:true,upsert:true,setDefaultsOnInsert:true}
  ).lean();
}


const RewardSettingsSchema=new Schema({key:{type:String,default:'global',unique:true},dailyBaseCoins:{type:Number,default:10,min:0,max:100000},weeklyStreakBonusCoins:{type:Number,default:20,min:0,max:100000},referralSignupBonusCoins:{type:Number,default:5,min:0,max:100000},otpVerificationBonusCoins:{type:Number,default:20,min:0,max:100000}},{timestamps:true,collection:'discoverrewardsettings'});
const RewardSettings=mongoose.models.DiscoverRewardSettings||mongoose.model('DiscoverRewardSettings',RewardSettingsSchema);
export async function getRewardSettings(){return RewardSettings.findOneAndUpdate({key:'global'},{$setOnInsert:{key:'global'}},{new:true,upsert:true,setDefaultsOnInsert:true}).lean();}
const GUEST_PERMISSION_KEYS=[
  'discover','randoms','profileViewing','search','follow','chat',
  'audioCalls','videoCalls','liveViewing','liveHosting','gifts',
  'coins','profileEditing','imageUploads'
] as const;
const GUEST_LIMITS={
  sessionDurationMinutes:{min:5,max:10080},
  maxProfilesPerDay:{min:0,max:100000},
  maxMessagesPerMinute:{min:0,max:1000},
  maxMessagesPerDay:{min:0,max:100000},
  maxRequestsPerMinute:{min:1,max:10000}
} as const;

const STAFF_PERMISSIONS=[
  'overview:view','users:view','users:manage','users:ban','users:unban',
  'users:delete','coins:adjust','verification:view','verification:review','reports:view','reports:review','gifts:view','gifts:manage','rewards:view','rewards:manage','support:view','support:reply','support:manage','agents:view','agents:manage','withdrawals:view','withdrawals:review','withdrawals:manage','diamonds:adjust','platform:view','platform:manage','audit:view','analytics:view','ads:view','ads:manage','catalog:view','catalog:manage','payments:view','payments:manage','payments:review'
];
async function makeStaffPassword(password:string){
  const salt=randomBytes(16).toString('hex');
  const key=await scrypt(password,salt,64) as Buffer;
  return salt+':'+key.toString('hex');
}
async function checkStaffPassword(password:string,stored:string){
  const [salt,keyHex]=stored.split(':');
  if(!salt||!keyHex)return false;
  const actual=await scrypt(password,salt,64) as Buffer;
  const expected=Buffer.from(keyHex,'hex');
  return actual.length===expected.length&&timingSafeEqual(actual,expected);
}

const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
function safeEqual(a:string,b:string){const x=Buffer.from(hash(a),'hex');const y=Buffer.from(hash(b),'hex');return timingSafeEqual(x,y);}
type AdminRequest=Request&{adminAuthenticated?:boolean;actorType?:'admin'|'staff';actorId?:string;staffPermissions?:string[]};
async function requireAdmin(req:AdminRequest,res:Response,next:NextFunction){
  try{
    const header=req.headers.authorization||'';
    const token=header.startsWith('Bearer ')?header.slice(7):'';
    if(!token)return res.status(401).json({error:'Admin sign in required'});
    const session=await AdminSession.findOne({tokenHash:hash(token),expiresAt:{$gt:new Date()}});
    if(!session)return res.status(401).json({error:'Admin session expired'});
    req.adminAuthenticated=true;req.actorType='admin';req.actorId=String(session._id);next();
  }catch{return res.status(500).json({error:'Admin authentication failed'});}
}

async function requirePermission(permission:string,req:AdminRequest,res:Response,next:NextFunction){
  try{
    const header=req.headers.authorization||'';
    const token=header.startsWith('Bearer ')?header.slice(7):'';
    if(!token)return res.status(401).json({error:'Admin or staff sign in required'});
    const tokenHash=hash(token);
    const admin=await AdminSession.findOne({tokenHash,expiresAt:{$gt:new Date()}}).select('_id');
    if(admin){
      req.adminAuthenticated=true;req.actorType='admin';req.actorId=String(admin._id);
      return next();
    }
    const session:any=await StaffSession.findOne({tokenHash,expiresAt:{$gt:new Date()}}).select('staffId');
    if(!session)return res.status(401).json({error:'Admin session expired'});
    const staff:any=await Staff.findOne({_id:session.staffId,isActive:true}).select('name email permissions');
    if(!staff)return res.status(403).json({error:'Staff account is inactive'});
    const permissions=Array.isArray(staff.permissions)?staff.permissions:[];
    if(!permissions.includes(permission))return res.status(403).json({error:'You do not have permission to perform this action'});
    req.actorType='staff';req.actorId=String(staff._id);req.staffPermissions=permissions;
    next();
  }catch{return res.status(500).json({error:'Authentication failed'});}
}
const access=(permission:string)=>(req:AdminRequest,res:Response,next:NextFunction)=>requirePermission(permission,req,res,next);
router.use((req:AdminRequest,res,next)=>{if(req.method==='GET'||req.path.includes('/login'))return next();res.on('finish',()=>{if(!req.actorType||!req.actorId)return;const safeDetails:any={};for(const key of ['status','amount','action','commissionRate','reason'])if(req.body?.[key]!==undefined)safeDetails[key]=String(req.body[key]).slice(0,500);AuditLog.create({actorType:req.actorType,actorId:req.actorId,action:req.method+' '+req.path,targetId:String(req.params.id||''),statusCode:res.statusCode,details:safeDetails}).catch(()=>undefined);});next();});


router.post('/staff/login',async(req,res)=>{
  try{
    const email=String(req.body.email||'').trim().toLowerCase();
    const password=String(req.body.password||'');
    if(!email||!password)return res.status(400).json({error:'Enter your email and password'});
    const staff:any=await Staff.findOne({email}).select('passwordHash name email permissions isActive');
    if(!staff||!await checkStaffPassword(password,staff.passwordHash))return res.status(401).json({error:'Invalid staff credentials'});
    if(!staff.isActive)return res.status(403).json({error:'This staff account is deactivated'});
    const token=randomBytes(32).toString('hex');
    await StaffSession.create({staffId:staff._id,tokenHash:hash(token),expiresAt:new Date(Date.now()+12*60*60*1000)});
    return res.json({token,expiresIn:43200,role:'staff',staff:{name:staff.name,email:staff.email,permissions:staff.permissions||[]}});
  }catch(error){
    console.error('[STAFF LOGIN ERROR]',error);
    return res.status(500).json({error:'Staff sign in failed'});
  }
});

router.get('/staff',requireAdmin,async(_req,res)=>{
  const staff=await Staff.find({}).select('name email permissions isActive createdAt updatedAt').sort({createdAt:-1}).lean();
  res.json({staff:staff.map((x:any)=>({id:String(x._id),name:x.name,email:x.email,permissions:x.permissions||[],isActive:x.isActive!==false,createdAt:x.createdAt||null}))});
});
router.post('/staff',requireAdmin,async(req,res)=>{
  try{
    const name=String(req.body.name||'').trim();
    const email=String(req.body.email||'').trim().toLowerCase();
    const password=String(req.body.password||'');
    const permissions:string[]=Array.isArray(req.body.permissions)?[...new Set((req.body.permissions as unknown[]).map(String))]:[];
    if(!name||name.length>100)return res.status(400).json({error:'Staff name is required (maximum 100 characters)'});
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return res.status(400).json({error:'Enter a valid email address'});
    if(password.length<8||password.length>200)return res.status(400).json({error:'Password must be 8–200 characters'});
    if(permissions.some((x:string)=>!STAFF_PERMISSIONS.includes(x)))return res.status(400).json({error:'Invalid staff permission'});
    const staff=await Staff.create({name,email,passwordHash:await makeStaffPassword(password),permissions,isActive:true});
    return res.status(201).json({ok:true,staff:{id:String(staff._id),name:staff.name,email:staff.email,permissions:staff.permissions,isActive:staff.isActive}});
  }catch(error:any){
    if(error?.code===11000)return res.status(409).json({error:'A staff account with this email already exists'});
    return res.status(500).json({error:'Could not create staff account'});
  }
});
router.patch('/staff/:id',requireAdmin,async(req,res)=>{
  try{
    const id=String(req.params.id);
    if(!mongoose.Types.ObjectId.isValid(id))return res.status(400).json({error:'Invalid staff id'});
    const update:any={};
    if(req.body.name!==undefined){
      const name=String(req.body.name).trim();
      if(!name||name.length>100)return res.status(400).json({error:'Invalid staff name'});
      update.name=name;
    }
    if(req.body.email!==undefined){
      const email=String(req.body.email).trim().toLowerCase();
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return res.status(400).json({error:'Invalid email address'});
      update.email=email;
    }
    if(req.body.permissions!==undefined){
      if(!Array.isArray(req.body.permissions))return res.status(400).json({error:'Permissions must be an array'});
      const permissions:string[]=[...new Set((req.body.permissions as unknown[]).map(String))];
      if(permissions.some((x:string)=>!STAFF_PERMISSIONS.includes(x)))return res.status(400).json({error:'Invalid staff permission'});
      update.permissions=permissions;
    }
    if(req.body.isActive!==undefined){
      if(typeof req.body.isActive!=='boolean')return res.status(400).json({error:'isActive must be boolean'});
      update.isActive=req.body.isActive;
    }
    if(req.body.password!==undefined){
      const password=String(req.body.password);
      if(password.length<8||password.length>200)return res.status(400).json({error:'Password must be 8–200 characters'});
      update.passwordHash=await makeStaffPassword(password);
    }
    if(!Object.keys(update).length)return res.status(400).json({error:'No changes supplied'});
    const staff:any=await Staff.findByIdAndUpdate(id,{$set:update},{new:true,runValidators:true}).select('name email permissions isActive').lean();
    if(!staff)return res.status(404).json({error:'Staff account not found'});
    if(update.isActive===false||update.passwordHash||update.permissions){
      await StaffSession.deleteMany({staffId:id});
    }
    return res.json({ok:true,staff:{id:String(staff._id),name:staff.name,email:staff.email,permissions:staff.permissions||[],isActive:staff.isActive!==false}});
  }catch(error:any){
    if(error?.code===11000)return res.status(409).json({error:'A staff account with this email already exists'});
    return res.status(500).json({error:'Could not update staff account'});
  }
});

router.post('/login',async(req,res)=>{
  const expectedEmail=process.env.DISCOVER_ADMIN_EMAIL||'';
  const expectedPassword=process.env.DISCOVER_ADMIN_PASSWORD||'';
  const email=String(req.body.email||'').trim().toLowerCase();
  const password=String(req.body.password||'');
  if(!expectedEmail||!expectedPassword)return res.status(503).json({error:'Admin credentials are not configured on the server'});
  if(!safeEqual(email,expectedEmail.trim().toLowerCase())||!safeEqual(password,expectedPassword))return res.status(401).json({error:'Invalid admin credentials'});
  const token=randomBytes(32).toString('hex');
  await AdminSession.create({tokenHash:hash(token),expiresAt:new Date(Date.now()+12*60*60*1000)});
  res.json({token,expiresIn:43200,role:'admin',permissions:['*']});
});
router.post('/logout',async(req,res)=>{
  const token=(req.headers.authorization||'').replace(/^Bearer /,'');
  if(!token)return res.status(401).json({error:'Sign in required'});
  const tokenHash=hash(token);
  await Promise.all([AdminSession.deleteOne({tokenHash}),StaffSession.deleteOne({tokenHash})]);
  res.json({ok:true});
});
router.get('/overview',access('overview:view'),async(_req,res)=>{
  const normalUsers:any={$or:[{accountType:'user'},{accountType:{$exists:false}}]};
  const [totalUsers,activeUsers,bannedUsers]=await Promise.all([
    userModel().countDocuments(normalUsers),
    userModel().countDocuments({$and:[normalUsers,{isActive:{$ne:false}}]}),
    userModel().countDocuments({$and:[normalUsers,{isActive:false}]})
  ]);
  res.json({totalUsers,activeUsers,bannedUsers,modules:{advertisements:'active',coins:'ledger',agents:'active',reports:'moderation',liveModeration:'active'}});
});
router.get('/operations/health',access('overview:view'),async(_req,res)=>{
 const states:Record<number,string>={0:'disconnected',1:'connected',2:'connecting',3:'disconnecting'};
 const database=states[mongoose.connection.readyState]||'unknown';
 const payment:any=await getPaymentSettings();
 const memory=process.memoryUsage();
 return res.json({status:database==='connected'?'healthy':'degraded',database,uptimeSeconds:Math.floor(process.uptime()),nodeVersion:process.version,memoryMb:{rss:Math.round(memory.rss/1048576),heapUsed:Math.round(memory.heapUsed/1048576),heapTotal:Math.round(memory.heapTotal/1048576)},integrations:{liveKitConfigured:liveKitConfigured(),binancePayConfigured:!!(process.env.BINANCE_PAY_API_KEY&&process.env.BINANCE_PAY_SECRET_KEY),binancePayEnabled:payment.binancePayEnabled===true,payoutEncryptionConfigured:payoutEncryptionConfigured()}});
});
router.patch('/users/:id/diamonds',access('diamonds:adjust'),async(req:AdminRequest,res)=>{const user=await userModel().findById(req.params.id);if(!user)return res.status(404).json({error:'User not found'});const amount=Number(req.body.amount),reason=String(req.body.reason||'').trim(),idempotencyKey=String(req.body.idempotencyKey||'');if(!Number.isInteger(amount)||amount===0||Math.abs(amount)>1000000)return res.status(400).json({error:'Diamond adjustment must be a non-zero whole number up to 1,000,000'});if(!reason||reason.length>500||!/^[a-f0-9-]{16,80}$/i.test(idempotencyKey))return res.status(400).json({error:'A reason and valid idempotency key are required'});let ledger:any;try{ledger=await DiamondTransaction.create({userId:user._id,amount,balanceAfter:0,type:'admin_adjustment',reason,idempotencyKey,actorType:req.actorType||'admin',actorId:req.actorId||'admin',status:'pending'});}catch(error:any){if(error?.code!==11000)throw error;const existing:any=await DiamondTransaction.findOne({userId:user._id,idempotencyKey}).lean();return res.json({ok:true,duplicate:true,transaction:existing});}const marker='diamondAppliedOps.'+idempotencyKey,condition:any={_id:user._id,[marker]:{$ne:true}};if(amount<0)condition.diamondBalance={$gte:Math.abs(amount)};const updated:any=await userModel().findOneAndUpdate(condition,{$inc:{diamondBalance:amount},$set:{[marker]:true}},{new:true}).select('diamondBalance').lean();if(!updated){await DiamondTransaction.deleteOne({_id:ledger._id});return res.status(400).json({error:'Insufficient diamond balance'});}const transaction:any=await DiamondTransaction.findOneAndUpdate({_id:ledger._id},{$set:{balanceAfter:Number(updated.diamondBalance||0),status:'completed'}},{new:true}).lean();return res.status(201).json({ok:true,diamondBalance:Number(updated.diamondBalance||0),transaction});});


router.post('/virtual-accounts',access('users:manage'),async(req,res)=>{const displayName=String(req.body.displayName||'').trim(),accountKind=String(req.body.accountKind||'');const bio=String(req.body.bio||'').trim().slice(0,500);if(displayName.length<2||displayName.length>60)return res.status(400).json({error:'Display name must be 2–60 characters'});if(!['ai','virtual','official'].includes(accountKind))return res.status(400).json({error:'Choose AI, Virtual or Official account'});let referralCode='VA'+randomBytes(5).toString('hex').toUpperCase();for(let i=0;i<5&&await userModel().exists({referralCode});i++)referralCode='VA'+randomBytes(5).toString('hex').toUpperCase();const passwordHash=await makeStaffPassword(randomBytes(32).toString('hex'));const user=await userModel().create({accountType:'user',accountKind,displayName,passwordHash,referralCode,isActive:true,coinBalance:0,diamondBalance:0,profile:{displayName,gender:'other',country:'',language:'English',bio,avatarUrl:'',isComplete:true}});return res.status(201).json({ok:true,user:{id:String(user._id),displayName,accountKind,referralCode}});});
router.patch('/users/:id/account-kind',access('users:manage'),async(req,res)=>{const accountKind=String(req.body.accountKind||'');if(!['human','ai','virtual','official'].includes(accountKind))return res.status(400).json({error:'Choose a valid account designation'});const user=await userModel().findOneAndUpdate({_id:req.params.id,accountType:{$ne:'guest'}},{$set:{accountKind}},{new:true}).select('accountKind').lean();if(!user)return res.status(404).json({error:'User not found'});return res.json({ok:true,accountKind:user.accountKind});});
router.get('/users',access('users:view'),async(req,res)=>{
  const q=String(req.query.q||'').trim().slice(0,100);
  const page=Math.max(1,Math.min(10000,Number(req.query.page)||1));
  const filter:any={$and:[{$or:[{accountType:'user'},{accountType:{$exists:false}}]}]};
  if(q){const safe=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');filter.$and.push({$or:[{email:{$regex:safe,$options:'i'}},{phone:{$regex:safe,$options:'i'}},{'profile.displayName':{$regex:safe,$options:'i'}}]});}
  const [users,total]=await Promise.all([
    userModel().find(filter).select('email phone profile isActive createdAt coinBalance diamondBalance accountKind').sort({createdAt:-1}).skip((page-1)*25).limit(25).lean(),
    userModel().countDocuments(filter)
  ]);
  res.json({users:users.map((u:any)=>({id:String(u._id),email:u.email||'',phone:u.phone||'',displayName:u.profile?.displayName||'',avatarUrl:u.profile?.avatarUrl||'',isActive:u.isActive!==false,coinBalance:Number(u.coinBalance||0),diamondBalance:Number(u.diamondBalance||0),accountKind:u.accountKind||'human',createdAt:u.createdAt||null})),total,page,pages:Math.max(1,Math.ceil(total/25))});
});


router.get('/rewards',access('rewards:view'),async(_req,res)=>{const settings:any=await getRewardSettings();return res.json({settings:{dailyBaseCoins:settings.dailyBaseCoins,weeklyStreakBonusCoins:settings.weeklyStreakBonusCoins,referralSignupBonusCoins:settings.referralSignupBonusCoins,otpVerificationBonusCoins:settings.otpVerificationBonusCoins}});});
router.put('/rewards',access('rewards:manage'),async(req,res)=>{const fields=['dailyBaseCoins','weeklyStreakBonusCoins','referralSignupBonusCoins','otpVerificationBonusCoins'];const settings:any={};for(const field of fields){const value=Number(req.body[field]);if(!Number.isInteger(value)||value<0||value>100000)return res.status(400).json({error:field+' must be a whole number from 0 to 100,000'});settings[field]=value;}await RewardSettings.findOneAndUpdate({key:'global'},{$set:settings,$setOnInsert:{key:'global'}},{new:true,upsert:true,setDefaultsOnInsert:true});return res.json({ok:true,settings});});

router.get('/gifts/settings',access('gifts:view'),async(_req,res)=>{const settings:any=await getGiftSettings();return res.json({settings:{recipientDiamondSharePercent:Number(settings.recipientDiamondSharePercent||0)}});});
router.put('/gifts/settings',access('gifts:manage'),async(req,res)=>{const recipientDiamondSharePercent=Number(req.body.recipientDiamondSharePercent);if(!Number.isFinite(recipientDiamondSharePercent)||recipientDiamondSharePercent<0||recipientDiamondSharePercent>100)return res.status(400).json({error:'Recipient Diamond share must be between 0 and 100 percent'});const settings={recipientDiamondSharePercent};await GiftSettings.findOneAndUpdate({key:'global'},{$set:settings,$setOnInsert:{key:'global'}},{new:true,upsert:true,setDefaultsOnInsert:true});return res.json({ok:true,settings});});
router.get('/gifts',access('gifts:view'),async(_req,res)=>{await ensureGiftCatalog();const gifts=await GiftCatalog.find({}).sort({sortOrder:1,name:1}).lean();return res.json({gifts:gifts.map((g:any)=>({id:g.id,name:g.name,emoji:g.emoji,coinCost:g.coinCost,active:g.active!==false,sortOrder:g.sortOrder||0}))});});
router.put('/gifts',access('gifts:manage'),async(req,res)=>{
 const items=Array.isArray(req.body.gifts)?req.body.gifts:[];
 if(items.length<1||items.length>100)return res.status(400).json({error:'Provide between 1 and 100 gift items'});
 const ids=new Set<string>();
 for(const item of items){const id=String(item.id||'').trim().toLowerCase(),name=String(item.name||'').trim(),emoji=String(item.emoji||'').trim(),coinCost=Number(item.coinCost);
  if(!/^[a-z0-9_-]{2,40}$/.test(id)||ids.has(id))return res.status(400).json({error:'Gift IDs must be unique and use 2–40 letters, numbers, _ or -'});
  if(!name||name.length>50||!emoji||emoji.length>12||!Number.isInteger(coinCost)||coinCost<1||coinCost>1000000)return res.status(400).json({error:'Each gift needs a name, emoji and whole-number coin cost between 1 and 1,000,000'});
  ids.add(id);
 }
 await ensureGiftCatalog();
 await GiftCatalog.updateMany({},{$set:{active:false}});
 await GiftCatalog.bulkWrite(items.map((item:any,index:number)=>({updateOne:{filter:{id:String(item.id).trim().toLowerCase()},update:{$set:{name:String(item.name).trim(),emoji:String(item.emoji).trim(),coinCost:Number(item.coinCost),active:item.active!==false,sortOrder:index}},upsert:true}})));
 const gifts=await GiftCatalog.find({}).sort({sortOrder:1,name:1}).lean();
 return res.json({ok:true,gifts:gifts.map((g:any)=>({id:g.id,name:g.name,emoji:g.emoji,coinCost:g.coinCost,active:g.active!==false,sortOrder:g.sortOrder||0}))});
});



router.post('/agents/:id/commission',access('agents:manage'),async(req:AdminRequest,res)=>{const agent:any=await Agent.findById(req.params.id);if(!agent)return res.status(404).json({error:'Agent not found'});if(agent.status!=='approved')return res.status(409).json({error:'Only approved Agents can receive commission adjustments'});const amount=Number(req.body.amount),reason=String(req.body.reason||'').trim(),idempotencyKey=String(req.body.idempotencyKey||'');if(!Number.isInteger(amount)||amount===0||Math.abs(amount)>1000000)return res.status(400).json({error:'Enter a non-zero whole-number adjustment up to 1,000,000'});if(!reason||reason.length>500)return res.status(400).json({error:'A reason of 1–500 characters is required'});if(!/^[a-f0-9-]{16,80}$/i.test(idempotencyKey))return res.status(400).json({error:'A valid idempotency key is required'});let transaction:any;try{transaction=await AgentCommissionTransaction.create({agentId:agent._id,amount,balanceAfter:0,reason,idempotencyKey,actorId:req.actorId||'admin',status:'pending'});}catch(error:any){if(error?.code!==11000)throw error;transaction=await AgentCommissionTransaction.findOne({agentId:agent._id,idempotencyKey}).lean();if(!transaction)return res.status(409).json({error:'Commission adjustment is already being processed'});if(transaction.status==='completed')return res.json({ok:true,duplicate:true,transaction});}const marker='commissionAppliedOps.'+idempotencyKey;const condition:any={_id:agent._id,[marker]:{$ne:true}};if(amount<0)condition.commissionBalance={$gte:Math.abs(amount)};const updated:any=await Agent.findOneAndUpdate(condition,{$inc:{commissionBalance:amount},$set:{[marker]:true}},{new:true}).select('commissionBalance').lean();if(!updated){const current:any=await Agent.findById(agent._id).select('commissionBalance commissionAppliedOps').lean();if(current?.commissionAppliedOps?.[idempotencyKey]===true){const completed:any=await AgentCommissionTransaction.findOneAndUpdate({agentId:agent._id,idempotencyKey},{$set:{balanceAfter:Number(current.commissionBalance||0),status:'completed'}},{new:true}).lean();return res.json({ok:true,duplicate:true,transaction:completed});}await AgentCommissionTransaction.deleteOne({agentId:agent._id,idempotencyKey});return res.status(400).json({error:'Insufficient Agent commission balance'});}const completed:any=await AgentCommissionTransaction.findOneAndUpdate({agentId:agent._id,idempotencyKey},{$set:{balanceAfter:Number(updated.commissionBalance||0),status:'completed'}},{new:true}).lean();return res.status(201).json({ok:true,transaction:completed});});






router.get('/catalog',access('catalog:view'),async(_req,res)=>{const rows=await CatalogListing.find({}).sort({sortOrder:1,createdAt:-1}).limit(500).lean();return res.json({listings:rows.map((x:any)=>({id:String(x._id),title:x.title,slug:x.slug,description:x.description,category:x.category,targetUrl:x.targetUrl,imageUrl:x.imageUrl||'',tags:x.tags||[],active:x.active!==false,sortOrder:x.sortOrder||0}))});});
router.post('/catalog',access('catalog:manage'),async(req,res)=>{const title=String(req.body.title||'').trim(),slug=String(req.body.slug||'').trim().toLowerCase(),description=String(req.body.description||'').trim(),category=String(req.body.category||''),targetUrl=String(req.body.targetUrl||'').trim(),imageUrl=String(req.body.imageUrl||'').trim(),tags=Array.isArray(req.body.tags)?[...new Set(req.body.tags.map((x:any)=>String(x).trim().slice(0,40)).filter(Boolean))].slice(0,12):[],sortOrder=Number(req.body.sortOrder||0);if(title.length<3||title.length>100||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||description.length<10||description.length>2000||!['app','website','tool'].includes(category)||!Number.isInteger(sortOrder)||sortOrder<0||sortOrder>10000)return res.status(400).json({error:'Invalid listing details'});try{const u=new URL(targetUrl);if(!['http:','https:'].includes(u.protocol))throw new Error();if(imageUrl){const image=new URL(imageUrl);if(!['http:','https:'].includes(image.protocol))throw new Error();}}catch{return res.status(400).json({error:'Listing and image URLs must use HTTP or HTTPS'});}try{const row=await CatalogListing.create({title,slug,description,category,targetUrl,imageUrl,tags,sortOrder,active:req.body.active!==false});return res.status(201).json({ok:true,id:String(row._id)});}catch(error:any){if(error?.code===11000)return res.status(409).json({error:'That listing slug is already in use'});throw error;}});
router.patch('/catalog/:id',access('catalog:manage'),async(req,res)=>{const update:any={};for(const key of ['title','slug','description','category','targetUrl','imageUrl','tags','active','sortOrder'])if(req.body[key]!==undefined)update[key]=req.body[key];if(update.title!==undefined&&(String(update.title).trim().length<3||String(update.title).length>100))return res.status(400).json({error:'Title must be 3–100 characters'});if(update.slug!==undefined&&!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(update.slug)))return res.status(400).json({error:'Invalid slug'});if(update.description!==undefined&&(String(update.description).trim().length<10||String(update.description).length>2000))return res.status(400).json({error:'Description must be 10–2000 characters'});if(update.category!==undefined&&!['app','website','tool'].includes(String(update.category)))return res.status(400).json({error:'Invalid category'});for(const key of ['targetUrl','imageUrl'])if(update[key]){try{const u=new URL(String(update[key]));if(!['http:','https:'].includes(u.protocol))throw new Error();}catch{return res.status(400).json({error:'URLs must use HTTP or HTTPS'});}}if(update.tags!==undefined)update.tags=Array.isArray(update.tags)?[...new Set(update.tags.map((x:any)=>String(x).trim().slice(0,40)).filter(Boolean))].slice(0,12):[];if(update.sortOrder!==undefined&&(!Number.isInteger(Number(update.sortOrder))||Number(update.sortOrder)<0||Number(update.sortOrder)>10000))return res.status(400).json({error:'Invalid sort order'});try{const row=await CatalogListing.findByIdAndUpdate(req.params.id,{$set:update},{new:true,runValidators:true});if(!row)return res.status(404).json({error:'Listing not found'});return res.json({ok:true});}catch(error:any){if(error?.code===11000)return res.status(409).json({error:'That listing slug is already in use'});throw error;}});
router.delete('/catalog/:id',access('catalog:manage'),async(req,res)=>{const row=await CatalogListing.findByIdAndUpdate(req.params.id,{$set:{active:false}},{new:true});if(!row)return res.status(404).json({error:'Listing not found'});return res.json({ok:true,active:false});});

router.get('/ads',access('ads:view'),async(_req,res)=>{const ads=await AdCampaign.find({}).sort({priority:-1,createdAt:-1}).limit(300).lean();return res.json({ads:ads.map((a:any)=>({id:String(a._id),title:a.title,body:a.body||'',imageUrl:a.imageUrl||'',targetUrl:a.targetUrl,placement:a.placement,active:a.active!==false,priority:a.priority||0,startsAt:a.startsAt||null,endsAt:a.endsAt||null,impressions:a.impressions||0,clicks:a.clicks||0}))});});
router.post('/ads',access('ads:manage'),async(req,res)=>{const title=String(req.body.title||'').trim(),body=String(req.body.body||'').trim(),imageUrl=String(req.body.imageUrl||'').trim(),targetUrl=String(req.body.targetUrl||'').trim(),placement=String(req.body.placement||'discover'),priority=Number(req.body.priority||0),startsAt=req.body.startsAt?new Date(req.body.startsAt):null,endsAt=req.body.endsAt?new Date(req.body.endsAt):null;if(title.length<3||title.length>100||body.length>500||!['discover','sidebar','wallet'].includes(placement)||!Number.isInteger(priority)||priority<0||priority>1000)return res.status(400).json({error:'Invalid campaign details'});try{const target=new URL(targetUrl);if(!['http:','https:'].includes(target.protocol))throw new Error();if(imageUrl){const image=new URL(imageUrl);if(!['http:','https:'].includes(image.protocol))throw new Error();}}catch{return res.status(400).json({error:'Target and image URLs must be valid HTTP or HTTPS URLs'});}if(startsAt&&Number.isNaN(startsAt.getTime())||endsAt&&Number.isNaN(endsAt.getTime())||startsAt&&endsAt&&endsAt<=startsAt)return res.status(400).json({error:'Campaign schedule is invalid'});const ad=await AdCampaign.create({title,body,imageUrl,targetUrl,placement,priority,startsAt,endsAt,active:req.body.active!==false});return res.status(201).json({ok:true,ad:{id:String(ad._id),title:ad.title,active:ad.active}});});
router.patch('/ads/:id',access('ads:manage'),async(req,res)=>{const update:any={};for(const key of ['title','body','imageUrl','targetUrl','placement','active','priority','startsAt','endsAt'])if(req.body[key]!==undefined)update[key]=req.body[key];if(update.title!==undefined&&(String(update.title).trim().length<3||String(update.title).length>100))return res.status(400).json({error:'Campaign title must be 3–100 characters'});if(update.placement!==undefined&&!['discover','sidebar','wallet'].includes(String(update.placement)))return res.status(400).json({error:'Invalid placement'});if(update.targetUrl!==undefined){try{const u=new URL(String(update.targetUrl));if(!['http:','https:'].includes(u.protocol))throw new Error();}catch{return res.status(400).json({error:'Target URL must be HTTP or HTTPS'});}}if(update.imageUrl){try{const u=new URL(String(update.imageUrl));if(!['http:','https:'].includes(u.protocol))throw new Error();}catch{return res.status(400).json({error:'Image URL must be HTTP or HTTPS'});}}const ad=await AdCampaign.findByIdAndUpdate(req.params.id,{$set:update},{new:true});if(!ad)return res.status(404).json({error:'Campaign not found'});return res.json({ok:true});});
router.get('/analytics',access('analytics:view'),async(_req,res)=>{const User=userModel(),CoinLedger=mongoose.models.DiscoverCoinTransaction,GiftEvent=mongoose.models.DiscoverGiftEvent;const [totalUsers,activeUsers,bannedUsers,totalCoinBalance,coinTotals,coinTransactionCount,pendingWithdrawals,paidWithdrawals,pendingSupportTickets,approvedAgents,pendingAgents,giftsSent,newUsers7d]=await Promise.all([User.countDocuments({$or:[{accountType:'user'},{accountType:{$exists:false}}]}),User.countDocuments({$or:[{accountType:'user'},{accountType:{$exists:false}}],isActive:{$ne:false}}),User.countDocuments({$or:[{accountType:'user'},{accountType:{$exists:false}}],isActive:false}),User.aggregate([{$match:{$or:[{accountType:'user'},{accountType:{$exists:false}}]}},{$group:{_id:null,total:{$sum:{$ifNull:['$coinBalance',0]}}}}]),CoinLedger?CoinLedger.aggregate([{$match:{status:'completed'}},{$group:{_id:null,credited:{$sum:{$cond:[{$gt:['$amount',0]},'$amount',0]}},debited:{$sum:{$cond:[{$lt:['$amount',0]},{$abs:'$amount'},0]}}}}]):[],CoinLedger?CoinLedger.countDocuments({status:'completed'}):0,Withdrawal.countDocuments({status:'pending'}),Withdrawal.countDocuments({status:'paid'}),SupportTicket.countDocuments({status:{$in:['open','in_progress','waiting_user']}}),Agent.countDocuments({status:'approved'}),Agent.countDocuments({status:'pending'}),GiftEvent?GiftEvent.countDocuments({}):0,User.countDocuments({$or:[{accountType:'user'},{accountType:{$exists:false}}],createdAt:{$gte:new Date(Date.now()-7*86400000)}})]);const balance=totalCoinBalance[0]||{},ledger=coinTotals[0]||{};return res.json({analytics:{totalUsers,activeUsers,bannedUsers,totalCoinBalance:Number(balance.total||0),coinsCredited:Number(ledger.credited||0),coinsDebited:Number(ledger.debited||0),coinTransactions:coinTransactionCount,pendingWithdrawals,paidWithdrawals,pendingSupportTickets,approvedAgents,pendingAgents,giftsSent,newUsers7d}});});
router.get('/audit-logs',access('audit:view'),async(req,res)=>{const limit=Math.max(1,Math.min(200,Number(req.query.limit)||100));const rows=await AuditLog.find({}).sort({createdAt:-1}).limit(limit).lean();return res.json({logs:rows.map((log:any)=>({id:String(log._id),actorType:log.actorType,actorId:log.actorId,action:log.action,targetId:log.targetId||'',statusCode:log.statusCode,details:log.details||{},createdAt:log.createdAt||null}))});});
router.get('/platform-settings',access('platform:view'),async(_req,res)=>{const settings:any=await getPlatformSettings();return res.json({settings});});
router.put('/platform-settings',access('platform:manage'),async(req,res)=>{const keys=['discoverEnabled','randomsEnabled','chatEnabled','walletEnabled','liveEnabled','supportEnabled','maintenanceMode'];const settings:any={};for(const key of keys)settings[key]=req.body[key]===true;const message=String(req.body.maintenanceMessage||'').trim();if(message.length>300)return res.status(400).json({error:'Maintenance message must be 300 characters or less'});settings.maintenanceMessage=message||'Discover is temporarily under maintenance.';await PlatformSettings.findOneAndUpdate({key:'global'},{$set:settings,$setOnInsert:{key:'global'}},{new:true,upsert:true,setDefaultsOnInsert:true});return res.json({ok:true,settings});});

router.get('/payments/settings',access('payments:view'),async(_req,res)=>{const settings:any=await getPaymentSettings();return res.json({settings});});
router.put('/payments/settings',access('payments:manage'),async(req,res)=>{const manualBdtEnabled=req.body.manualBdtEnabled===true;if(manualBdtEnabled&&!payoutEncryptionConfigured())return res.status(400).json({error:'Configure DISCOVER_PAYOUT_ENCRYPTION_KEY before enabling manual BDT recharge'});const binancePayEnabled=req.body.binancePayEnabled===true;if(binancePayEnabled&&(!process.env.BINANCE_PAY_API_KEY||!process.env.BINANCE_PAY_SECRET_KEY))return res.status(400).json({error:'Configure BINANCE_PAY_API_KEY and BINANCE_PAY_SECRET_KEY on the server before enabling Binance Pay'});const coinsPerBdt=Number(req.body.coinsPerBdt),minimumBdt=Number(req.body.minimumBdt),maximumBdt=Number(req.body.maximumBdt),methods=Array.isArray(req.body.methods)?req.body.methods.map((v:any)=>String(v)).filter((v:string)=>['bkash','nagad','bank'].includes(v)):[],instructions=String(req.body.instructions||'').trim();const binancePayCoinsPerUsdt=Number(req.body.binancePayCoinsPerUsdt),binancePayMinimumUsdt=Number(req.body.binancePayMinimumUsdt),binancePayMaximumUsdt=Number(req.body.binancePayMaximumUsdt),allowedCrypto=['USDT','USDC','BNB','BTC'],binancePaySupportedCurrencies=Array.isArray(req.body.binancePaySupportedCurrencies)?[...new Set(req.body.binancePaySupportedCurrencies.map((v:any)=>String(v).toUpperCase()).filter((v:string)=>allowedCrypto.includes(v)))]:[];if(!Number.isFinite(coinsPerBdt)||coinsPerBdt<0.01||coinsPerBdt>1000||!Number.isInteger(minimumBdt)||minimumBdt<1||!Number.isInteger(maximumBdt)||maximumBdt<minimumBdt||maximumBdt>10000000||!methods.length||instructions.length>2000)return res.status(400).json({error:'Invalid manual recharge settings'});if(!Number.isFinite(binancePayCoinsPerUsdt)||binancePayCoinsPerUsdt<0.01||binancePayCoinsPerUsdt>1000000||!Number.isFinite(binancePayMinimumUsdt)||binancePayMinimumUsdt<0.01||binancePayMinimumUsdt>100000||!Number.isFinite(binancePayMaximumUsdt)||binancePayMaximumUsdt<binancePayMinimumUsdt||binancePayMaximumUsdt>100000||!binancePaySupportedCurrencies.length)return res.status(400).json({error:'Invalid Binance Pay settings'});const settings={manualBdtEnabled,coinsPerBdt,minimumBdt,maximumBdt,methods:[...new Set(methods)],instructions,binancePayEnabled,binancePayCoinsPerUsdt,binancePayMinimumUsdt,binancePayMaximumUsdt,binancePaySupportedCurrencies};await PaymentSettings.findOneAndUpdate({key:'global'},{$set:settings,$setOnInsert:{key:'global'}},{new:true,upsert:true,setDefaultsOnInsert:true});return res.json({ok:true,settings});});
async function accrueAgentCommissionForRecharge(recharge:any){
 const referredUser:any=await userModel().findById(recharge.userId).select('referredByAgent').lean();
 if(!referredUser?.referredByAgent)return {accrued:false,amount:0};
 const agent:any=await Agent.findById(referredUser.referredByAgent).select('_id status commissionRate').lean();
 if(!agent)return {accrued:false,amount:0};
 const idempotencyKey='recharge_commission_'+String(recharge._id);
 let transaction:any=await AgentCommissionTransaction.findOne({agentId:agent._id,idempotencyKey});
 if(!transaction){
  if(agent.status!=='approved')return {accrued:false,amount:0};
  const rate=Math.max(0,Math.min(100,Number(agent.commissionRate)||0));
  const amount=Math.floor(Number(recharge.amountBdt)*rate/100);
  if(!Number.isSafeInteger(amount)||amount<1)return {accrued:false,amount:0};
  try{
   transaction=await AgentCommissionTransaction.create({agentId:agent._id,amount,balanceAfter:0,reason:'Commission from approved BDT recharge '+String(recharge._id),idempotencyKey,actorId:'system:recharge-settlement',source:'manual_bdt_recharge',referenceId:String(recharge._id),status:'pending'});
  }catch(error:any){
   if(error?.code!==11000)throw error;
   transaction=await AgentCommissionTransaction.findOne({agentId:agent._id,idempotencyKey});
   if(!transaction)throw new Error('Agent commission ledger entry could not be recovered');
  }
 }
 if(transaction.status==='completed')return {accrued:true,duplicate:true,amount:Number(transaction.amount)};
 const commissionAmount=Number(transaction.amount);
 if(!Number.isSafeInteger(commissionAmount)||commissionAmount<1)throw new Error('Stored Agent commission amount is invalid');
 const marker='commissionAppliedOps.'+idempotencyKey;
 const updated:any=await Agent.findOneAndUpdate({_id:agent._id,[marker]:{$ne:true}},{$inc:{commissionBalance:commissionAmount},$set:{[marker]:true}},{new:true}).select('commissionBalance').lean();
 if(updated){
  const completed:any=await AgentCommissionTransaction.findOneAndUpdate({agentId:agent._id,idempotencyKey},{$set:{balanceAfter:Number(updated.commissionBalance||0),status:'completed'}},{new:true}).lean();
  return {accrued:true,duplicate:false,amount:commissionAmount,transactionId:String(completed?._id||transaction._id)};
 }
 const current:any=await Agent.findById(agent._id).select('commissionBalance commissionAppliedOps').lean();
 if(current?.commissionAppliedOps?.[idempotencyKey]===true){
  const completed:any=await AgentCommissionTransaction.findOneAndUpdate({agentId:agent._id,idempotencyKey},{$set:{balanceAfter:Number(current.commissionBalance||0),status:'completed'}},{new:true}).lean();
  return {accrued:true,duplicate:true,amount:Number(completed?.amount||commissionAmount),transactionId:String(completed?._id||transaction._id)};
 }
 throw new Error('Agent commission could not be applied; retry the recharge approval');
}
router.get('/payments/binance/orders',access('payments:view'),async(req,res)=>{
 const status=String(req.query.status||'all'),filter:any={};
 if(status!=='all'){if(!['creating','pending','paid','closed','failed'].includes(status))return res.status(400).json({error:'Invalid Binance Pay order status'});filter.status=status;}
 const Model=mongoose.model('DiscoverBinancePayOrder');
 const rows=await Model.find(filter).sort({createdAt:-1}).limit(300).lean();
 const users=await userModel().find({_id:{$in:rows.map((row:any)=>row.userId)}}).select('profile.displayName email phone').lean();
 const byId=new Map(users.map((user:any)=>[String(user._id),user]));
 return res.json({orders:rows.map((row:any)=>{const user:any=byId.get(String(row.userId));return{id:String(row._id),userId:String(row.userId),userName:user?.profile?.displayName||'Discover user',contact:user?.email||user?.phone||'',merchantTradeNo:row.merchantTradeNo,amountUsdt:row.amountUsdt,coinsToCredit:row.coinsToCredit,status:row.status,transactionId:row.transactionId||'',createdAt:row.createdAt||null,paidAt:row.paidAt||null};})});
});
router.get('/payments/recharges',access('payments:view'),async(req,res)=>{const status=String(req.query.status||'all'),filter:any={};if(status!=='all'){if(!['pending','approved','rejected'].includes(status))return res.status(400).json({error:'Invalid recharge status'});filter.status=status;}const rows=await RechargeRequest.find(filter).sort({createdAt:-1}).limit(300).lean();const users=await userModel().find({_id:{$in:rows.map((r:any)=>r.userId)}}).select('profile.displayName email phone').lean();const byId=new Map(users.map((u:any)=>[String(u._id),u]));return res.json({requests:rows.map((r:any)=>{const u:any=byId.get(String(r.userId));return{id:String(r._id),userId:String(r.userId),userName:u?.profile?.displayName||'Discover user',contact:u?.email||u?.phone||'',method:r.method,amountBdt:r.amountBdt,coinsCredited:r.coinsCredited||0,senderAccount:decryptPayoutAccount(r.senderAccountEncrypted),transactionReference:decryptPayoutAccount(r.transactionReferenceEncrypted),status:r.status,reviewNote:r.reviewNote||'',createdAt:r.createdAt||null};})});});
router.patch('/payments/recharges/:id',access('payments:review'),async(req:AdminRequest,res)=>{const recharge:any=await RechargeRequest.findById(req.params.id);if(!recharge)return res.status(404).json({error:'Recharge request not found'});if(recharge.status!=='pending')return res.status(409).json({error:'Recharge request has already been reviewed'});const status=String(req.body.status||''),note=String(req.body.note||'').trim().slice(0,500);if(!['approved','rejected'].includes(status))return res.status(400).json({error:'Invalid recharge decision'});let coinsCredited=0;if(status==='approved'){const settings:any=await getPaymentSettings();coinsCredited=Math.floor(Number(recharge.amountBdt)*Number(settings.coinsPerBdt));if(!Number.isSafeInteger(coinsCredited)||coinsCredited>100000000)return res.status(400).json({error:'Recharge coin credit exceeds the configured safety cap'});if(coinsCredited<1)return res.status(400).json({error:'Configured BDT-to-Coin rate produces no coins'});const Ledger=mongoose.model('DiscoverCoinTransaction'),idempotencyKey='recharge_'+String(recharge._id);let ledger:any=await Ledger.findOne({userId:recharge.userId,idempotencyKey});if(!ledger)ledger=await Ledger.create({userId:recharge.userId,amount:coinsCredited,balanceAfter:null,type:'recharge',reason:'Approved manual BDT recharge',source:'manual_bdt_recharge',actorType:req.actorType||'admin',actorId:req.actorId||'admin',idempotencyKey,status:'pending'});const result=await applyCoinAdjustment(ledger);if(result.status!=='completed')return res.status(409).json({error:'Could not credit recharge coins; verify the wallet ledger before retrying'});try{await accrueAgentCommissionForRecharge(recharge);}catch(error){console.error('[AGENT COMMISSION ACCRUAL]',error);return res.status(409).json({error:'Recharge coins were credited, but Agent commission settlement is pending. Retry this approval to reconcile the commission.'});}}recharge.status=status;recharge.coinsCredited=coinsCredited;recharge.reviewNote=note;recharge.reviewedBy=req.actorId||'admin';recharge.reviewedAt=new Date();await recharge.save();return res.json({ok:true,status,coinsCredited});});
router.get('/withdrawal-settings',access('withdrawals:view'),async(_req,res)=>{const settings:any=await WithdrawalSettings.findOneAndUpdate({key:'global'},{$setOnInsert:{key:'global'}},{new:true,upsert:true,setDefaultsOnInsert:true}).lean();return res.json({settings});});
router.put('/withdrawal-settings',access('withdrawals:manage'),async(req,res)=>{const withdrawalsEnabled=req.body.withdrawalsEnabled===true,requireVerifiedProfile=req.body.requireVerifiedProfile===true;if(withdrawalsEnabled&&!payoutEncryptionConfigured())return res.status(400).json({error:'Configure DISCOVER_PAYOUT_ENCRYPTION_KEY before enabling withdrawals'});const minimumCoins=Number(req.body.minimumCoins),maximumCoins=Number(req.body.maximumCoins),feePercent=Number(req.body.feePercent),minimumAccountAgeDays=Number(req.body.minimumAccountAgeDays),minimumReferralCount=Number(req.body.minimumReferralCount);if(!Number.isInteger(minimumCoins)||minimumCoins<1||minimumCoins>100000000||!Number.isInteger(maximumCoins)||maximumCoins<minimumCoins||maximumCoins>100000000)return res.status(400).json({error:'Set valid minimum and maximum coin amounts'});if(!Number.isFinite(feePercent)||feePercent<0||feePercent>30)return res.status(400).json({error:'Fee must be between 0 and 30 percent'});if(!Number.isInteger(minimumAccountAgeDays)||minimumAccountAgeDays<0||minimumAccountAgeDays>3650||!Number.isInteger(minimumReferralCount)||minimumReferralCount<0||minimumReferralCount>1000000)return res.status(400).json({error:'Eligibility requirements are invalid'});const settings={withdrawalsEnabled,minimumCoins,maximumCoins,feePercent,requireVerifiedProfile,minimumAccountAgeDays,minimumReferralCount};await WithdrawalSettings.findOneAndUpdate({key:'global'},{$set:settings,$setOnInsert:{key:'global'}},{new:true,upsert:true,setDefaultsOnInsert:true});return res.json({ok:true,settings});});
router.get('/withdrawals',access('withdrawals:view'),async(req,res)=>{const status=String(req.query.status||'all');const filter:any={};if(status!=='all'){if(!['pending','approved','rejected','paid'].includes(status))return res.status(400).json({error:'Invalid withdrawal status'});filter.status=status;}const rows=await Withdrawal.find(filter).sort({createdAt:-1}).limit(300).lean();const ids=rows.map((x:any)=>x.userId);const users=await userModel().find({_id:{$in:ids}}).select('profile.displayName email phone').lean();const byId=new Map(users.map((u:any)=>[String(u._id),u]));return res.json({withdrawals:rows.map((w:any)=>{const u:any=byId.get(String(w.userId));return{id:String(w._id),userId:String(w.userId),userName:u?.profile?.displayName||'Deleted user',contact:u?.email||u?.phone||'',amount:w.amount,feeCoins:w.feeCoins,netCoins:w.netCoins,payoutMethod:w.payoutMethod,payoutAccount:payoutEncryptionConfigured()?decryptPayoutAccount(w.payoutAccountEncrypted):'Encryption key unavailable',status:w.status,reviewNote:w.reviewNote||'',createdAt:w.createdAt||null};})});});
router.patch('/withdrawals/:id',access('withdrawals:review'),async(req:AdminRequest,res)=>{const withdrawal:any=await Withdrawal.findById(req.params.id);if(!withdrawal)return res.status(404).json({error:'Withdrawal request not found'});const status=String(req.body.status||''),note=String(req.body.note||'').trim().slice(0,500);if(!['approved','rejected','paid'].includes(status))return res.status(400).json({error:'Invalid withdrawal decision'});if(status==='approved'&&withdrawal.status!=='pending')return res.status(409).json({error:'Only pending withdrawals can be approved'});if(status==='rejected'&&withdrawal.status!=='pending')return res.status(409).json({error:'Only pending withdrawals can be rejected'});if(status==='paid'&&withdrawal.status!=='approved')return res.status(409).json({error:'Only approved withdrawals can be marked paid'});if(status==='rejected'){const Ledger=mongoose.model('DiscoverCoinTransaction');const idempotencyKey='withdrawal_refund_'+String(withdrawal._id);let ledger:any=await Ledger.findOne({userId:withdrawal.userId,idempotencyKey});if(!ledger)ledger=await Ledger.create({userId:withdrawal.userId,amount:withdrawal.amount,balanceAfter:null,type:'withdrawal_refund',reason:'Refund for rejected withdrawal '+String(withdrawal._id),source:'withdrawal_refund',actorType:req.actorType||'admin',actorId:req.actorId||'admin',idempotencyKey,status:'pending'});const result=await applyCoinAdjustment(ledger);if(result.status!=='completed')return res.status(409).json({error:'Could not refund coins; verify the wallet ledger before retrying'});}withdrawal.status=status;withdrawal.reviewNote=note;withdrawal.reviewedBy=req.actorId||'admin';withdrawal.reviewedAt=new Date();await withdrawal.save();return res.json({ok:true,status,refunded:status==='rejected'});});
router.get('/agents',access('agents:view'),async(_req,res)=>{const agents=await Agent.find({}).sort({createdAt:-1}).limit(500).lean();const ids=agents.map((a:any)=>a.userId);const users=await userModel().find({_id:{$in:ids}}).select('profile.displayName email phone').lean();const byId=new Map(users.map((u:any)=>[String(u._id),u]));return res.json({agents:agents.map((a:any)=>{const u:any=byId.get(String(a.userId));return{id:String(a._id),userId:String(a.userId),name:u?.profile?.displayName||'Discover user',contact:u?.email||u?.phone||'',status:a.status,code:a.code||'',commissionRate:Number(a.commissionRate||0),referralCount:Number(a.referralCount||0),commissionBalance:Number(a.commissionBalance||0),applicationMessage:a.applicationMessage||'',reviewNote:a.reviewNote||'',createdAt:a.createdAt||null};})});});
router.get('/agents/:id/commission-transactions',access('agents:view'),async(req,res)=>{
 const id=String(req.params.id);if(!mongoose.Types.ObjectId.isValid(id))return res.status(400).json({error:'Invalid Agent'});
 const agent=await Agent.findById(id).select('_id');if(!agent)return res.status(404).json({error:'Agent not found'});
 const rows=await AgentCommissionTransaction.find({agentId:agent._id}).sort({createdAt:-1}).limit(100).lean();
 return res.json({transactions:rows.map((x:any)=>({id:String(x._id),amount:Number(x.amount||0),balanceAfter:Number(x.balanceAfter||0),reason:x.reason||'',source:x.source||'admin_adjustment',referenceId:x.referenceId||'',status:x.status||'completed',createdAt:x.createdAt||null}))});
});
router.post('/agents/:id/payouts',access('agents:manage'),async(req:AdminRequest,res)=>{
 const id=String(req.params.id);if(!mongoose.Types.ObjectId.isValid(id))return res.status(400).json({error:'Invalid Agent'});
 const agent:any=await Agent.findById(id);if(!agent)return res.status(404).json({error:'Agent not found'});
 const amount=Number(req.body.amount),reference=String(req.body.reference||'').trim(),note=String(req.body.note||'').trim(),idempotencyKey=String(req.body.idempotencyKey||'');
 if(!Number.isInteger(amount)||amount<1||amount>100000000)return res.status(400).json({error:'Payout amount must be a positive whole BDT amount'});
 if(reference.length<3||reference.length>120)return res.status(400).json({error:'Enter a payout transaction/reference ID (3–120 characters)'});
 if(note.length>500)return res.status(400).json({error:'Payout note must be 500 characters or fewer'});
 if(!/^[a-f0-9-]{16,80}$/i.test(idempotencyKey))return res.status(400).json({error:'A valid idempotency key is required'});
 let transaction:any;
 try{transaction=await AgentCommissionTransaction.create({agentId:agent._id,amount:-amount,balanceAfter:0,reason:note||'Manual Agent commission payout',idempotencyKey,actorId:req.actorId||'admin',source:'agent_payout',referenceId:reference,status:'pending'});}
 catch(error:any){if(error?.code!==11000)throw error;transaction=await AgentCommissionTransaction.findOne({agentId:agent._id,idempotencyKey}).lean();if(!transaction)return res.status(409).json({error:'Payout is already being processed'});if(transaction.status==='completed')return res.json({ok:true,duplicate:true,transaction});}
 if(Number(transaction.amount)!==-amount||transaction.source!=='agent_payout'||transaction.referenceId!==reference)return res.status(409).json({error:'Idempotency key was already used for a different payout'});
 const marker='commissionAppliedOps.'+idempotencyKey;
 const updated:any=await Agent.findOneAndUpdate({_id:agent._id,[marker]:{$ne:true},commissionBalance:{$gte:amount}},{$inc:{commissionBalance:-amount},$set:{[marker]:true}},{new:true}).select('commissionBalance').lean();
 if(!updated){
  const current:any=await Agent.findById(agent._id).select('commissionBalance commissionAppliedOps').lean();
  if(current?.commissionAppliedOps?.[idempotencyKey]===true){const completed:any=await AgentCommissionTransaction.findOneAndUpdate({agentId:agent._id,idempotencyKey},{$set:{balanceAfter:Number(current.commissionBalance||0),status:'completed'}},{new:true}).lean();return res.json({ok:true,duplicate:true,transaction:completed});}
  await AgentCommissionTransaction.deleteOne({agentId:agent._id,idempotencyKey});return res.status(400).json({error:'Insufficient Agent commission balance'});
 }
 const completed:any=await AgentCommissionTransaction.findOneAndUpdate({agentId:agent._id,idempotencyKey},{$set:{balanceAfter:Number(updated.commissionBalance||0),status:'completed'}},{new:true}).lean();
 return res.status(201).json({ok:true,transaction:completed});
});
router.patch('/agents/:id',access('agents:manage'),async(req,res)=>{const agent:any=await Agent.findById(req.params.id);if(!agent)return res.status(404).json({error:'Agent application not found'});const status=String(req.body.status||agent.status),commissionRate=Number(req.body.commissionRate??agent.commissionRate),reviewNote=String(req.body.reviewNote||'').trim().slice(0,500);if(!['pending','approved','rejected','suspended'].includes(status))return res.status(400).json({error:'Invalid Agent status'});if(!Number.isFinite(commissionRate)||commissionRate<0||commissionRate>100)return res.status(400).json({error:'Commission rate must be between 0 and 100'});const update:any={status,commissionRate,reviewNote};if(status==='approved'&&!agent.code){let code='AG'+randomBytes(5).toString('hex').toUpperCase();for(let i=0;i<3&&await Agent.exists({code});i++)code='AG'+randomBytes(5).toString('hex').toUpperCase();update.code=code;update.approvedAt=new Date();}if(status!=='approved')update.approvedAt=agent.approvedAt||null;await Agent.updateOne({_id:agent._id},{$set:update});return res.json({ok:true,status,code:update.code||agent.code||'',commissionRate});});
router.get('/support/tickets',access('support:view'),async(req,res)=>{const status=String(req.query.status||'open');const filter:any={};if(['open','in_progress','waiting_user','closed'].includes(status))filter.status=status;const tickets=await SupportTicket.find(filter).sort({lastMessageAt:-1}).limit(100).lean();const ids=[...new Set(tickets.map((t:any)=>String(t.userId)))];const assignedIds=[...new Set(tickets.map((t:any)=>String(t.assignedTo||'')).filter(Boolean))];const [users,assignees]=await Promise.all([userModel().find({_id:{$in:ids}}).select('profile.displayName email phone').lean(),Staff.find({_id:{$in:assignedIds}}).select('name').lean()]);const byId=new Map(users.map((u:any)=>[String(u._id),u]));const staffById=new Map(assignees.map((u:any)=>[String(u._id),u]));return res.json({tickets:tickets.map((t:any)=>{const u:any=byId.get(String(t.userId)),staff:any=staffById.get(String(t.assignedTo||''));return{id:String(t._id),userId:String(t.userId),userName:u?.profile?.displayName||'Discover user',contact:u?.email||u?.phone||'',subject:t.subject,category:t.category,status:t.status,assignedTo:t.assignedTo?String(t.assignedTo):'',assigneeName:staff?.name||'',createdAt:t.createdAt||null,lastMessageAt:t.lastMessageAt||null};})});});
router.get('/support/tickets/:id/messages',access('support:view'),async(req,res)=>{const ticket:any=await SupportTicket.findById(req.params.id).lean();if(!ticket)return res.status(404).json({error:'Support ticket not found'});const messages=await SupportMessage.find({ticketId:ticket._id}).sort({createdAt:1}).limit(200).lean();await SupportMessage.updateMany({ticketId:ticket._id,senderType:'user',readAt:null},{$set:{readAt:new Date()}});return res.json({ticket:{id:String(ticket._id),subject:ticket.subject,category:ticket.category,status:ticket.status,userId:String(ticket.userId),assignedTo:ticket.assignedTo?String(ticket.assignedTo):''},messages:messages.map((m:any)=>({id:String(m._id),senderType:m.senderType,text:m.text,createdAt:m.createdAt||null}))});});
router.post('/support/tickets/:id/messages',access('support:reply'),async(req:AdminRequest,res)=>{const text=String(req.body.text||'').trim();if(text.length<1||text.length>2000)return res.status(400).json({error:'Reply must be 1–2,000 characters'});const ticket:any=await SupportTicket.findById(req.params.id);if(!ticket)return res.status(404).json({error:'Support ticket not found'});if(ticket.status==='closed')return res.status(409).json({error:'Ticket is closed'});const message=await SupportMessage.create({ticketId:ticket._id,senderType:req.actorType||'admin',senderId:req.actorId||'admin',text});ticket.status='waiting_user';ticket.lastMessageAt=new Date();await ticket.save();return res.status(201).json({ok:true,message:{id:String(message._id),senderType:message.senderType,text,createdAt:message.createdAt}});});
router.patch('/support/tickets/:id',access('support:manage'),async(req:AdminRequest,res)=>{const ticket:any=await SupportTicket.findById(req.params.id);if(!ticket)return res.status(404).json({error:'Support ticket not found'});const update:any={};if(req.body.status!==undefined){const status=String(req.body.status);if(!['open','in_progress','waiting_user','closed'].includes(status))return res.status(400).json({error:'Invalid ticket status'});update.status=status;}if(req.body.assignedTo!==undefined){let assignedTo=String(req.body.assignedTo||'').trim();if(assignedTo==='me'&&req.actorType==='staff')assignedTo=String(req.actorId||'');if(!assignedTo)update.assignedTo=null;else{if(!/^[a-f0-9]{24}$/i.test(assignedTo)||!await Staff.exists({_id:assignedTo,isActive:true}))return res.status(400).json({error:'Choose an active Staff account'});update.assignedTo=assignedTo;}}if(!Object.keys(update).length)return res.status(400).json({error:'No ticket changes provided'});await SupportTicket.updateOne({_id:ticket._id},{$set:update});return res.json({ok:true,status:update.status||ticket.status,assignedTo:update.assignedTo===undefined?ticket.assignedTo:update.assignedTo});});

router.get('/live/events',access('reports:view'),async(_req,res)=>{
 const rows:any[]=await AdminLiveEvent.find({status:{$in:['scheduled','starting','live']}}).sort({scheduledAt:1}).limit(300).lean();
 const hosts:any[]=rows.length?await userModel().find({_id:{$in:rows.map(row=>row.hostId)}}).select('profile.displayName email phone').lean():[];
 const byId=new Map(hosts.map((user:any)=>[String(user._id),user]));
 return res.json({events:rows.map((event:any)=>{const user:any=byId.get(String(event.hostId));return{id:String(event._id),hostId:String(event.hostId),hostName:user?.profile?.displayName||'Deleted user',contact:user?.email||user?.phone||'',title:event.title,category:event.category,description:event.description||'',scheduledAt:event.scheduledAt,status:event.status,roomId:event.roomId?String(event.roomId):null,startedAt:event.startedAt||null};})});
});
router.post('/live/events/:id/cancel',access('reports:review'),async(req,res)=>{
 const id=String(req.params.id);if(!mongoose.Types.ObjectId.isValid(id))return res.status(400).json({error:'Invalid live event'});
 const event:any=await AdminLiveEvent.findOneAndUpdate({_id:id,status:'scheduled'},{$set:{status:'cancelled'}},{new:true});
 if(!event)return res.status(404).json({error:'Scheduled event not found or already started'});
 return res.json({ok:true,status:event.status});
});
router.get('/live/rooms',access('reports:view'),async(_req,res)=>{
 const rooms:any[]=await AdminLiveRoom.find({status:'live'}).sort({startedAt:-1}).limit(200).lean();
 const ids=rooms.map(x=>x._id),hostIds=rooms.map(x=>x.hostId);
 const [counts,hosts]=await Promise.all([
  ids.length?AdminLiveParticipant.aggregate([{$match:{roomId:{$in:ids},status:'joined'}},{$group:{_id:'$roomId',count:{$sum:1}}}]):[],
  hostIds.length?userModel().find({_id:{$in:hostIds}}).select('profile.displayName profile.avatarUrl isActive').lean():[]
 ]);
 const countMap=new Map(counts.map((x:any)=>[String(x._id),Number(x.count)])),hostMap=new Map(hosts.map((x:any)=>[String(x._id),x]));
 return res.json({rooms:rooms.map(room=>{const host:any=hostMap.get(String(room.hostId));return{id:String(room._id),hostId:String(room.hostId),hostName:host?.profile?.displayName||'Deleted user',hostActive:host?.isActive!==false,title:room.title,category:room.category,status:room.status,viewerCount:countMap.get(String(room._id))||0,startedAt:room.startedAt};})});
});
router.get('/live/rooms/:id/participants',access('reports:view'),async(req,res)=>{
 const roomId=String(req.params.id);if(!mongoose.Types.ObjectId.isValid(roomId))return res.status(400).json({error:'Invalid live room'});
 const room:any=await AdminLiveRoom.findOne({_id:roomId,status:'live'}).select('_id mediaProvider mediaRoomId').lean();
 if(!room)return res.status(404).json({error:'Active live room not found'});
 const joined:any[]=await AdminLiveParticipant.find({roomId:room._id,status:'joined'}).sort({joinedAt:1}).limit(500).lean();
 const ids=joined.map(x=>x.userId);
 const people:any[]=ids.length?await userModel().find({_id:{$in:ids}}).select('profile.displayName accountType isActive').lean():[];
 const byId=new Map(people.map((x:any)=>[String(x._id),x]));
 return res.json({participants:joined.map(x=>{const person:any=byId.get(String(x.userId));return{id:String(x.userId),name:person?.profile?.displayName||'Deleted user',accountType:person?.accountType||'user',active:person?.isActive!==false,joinedAt:x.joinedAt||null};}),mediaAvailable:room.mediaProvider==='livekit'&&liveKitConfigured()});
});
router.post('/live/rooms/:id/participants/:userId/remove',access('reports:review'),async(req:AdminRequest,res)=>{
 const roomId=String(req.params.id),userId=String(req.params.userId);
 if(!mongoose.Types.ObjectId.isValid(roomId)||!mongoose.Types.ObjectId.isValid(userId))return res.status(400).json({error:'Invalid room or participant'});
 const room:any=await AdminLiveRoom.findOne({_id:roomId,status:'live'}).select('mediaProvider mediaRoomId').lean();
 if(!room)return res.status(404).json({error:'Active live room not found'});
 const participant:any=await AdminLiveParticipant.findOne({roomId:room._id,userId,status:'joined'});
 if(!participant)return res.status(404).json({error:'Active viewer not found'});
 if(room.mediaProvider==='livekit'&&room.mediaRoomId){
  if(!liveKitConfigured())return res.status(503).json({error:'LiveKit is not configured; viewer cannot be removed from media'});
  try{await removeLiveKitParticipant(room.mediaRoomId,userId);}catch(error){console.error('[ADMIN LIVEKIT PARTICIPANT REMOVE]',error);return res.status(502).json({error:'Could not remove participant from LiveKit. Retry after checking the media server.'});}
 }
 participant.status='left';participant.leftAt=new Date();await participant.save();
 return res.json({ok:true,participantId:userId});
});
router.get('/live/reports',access('reports:view'),async(req,res)=>{
 const status=String(req.query.status||'pending');if(!['pending','reviewed','dismissed','all'].includes(status))return res.status(400).json({error:'Invalid live report status'});
 const filter:any=status==='all'?{}:{status};
 const rows:any[]=await AdminLiveReport.find(filter).sort({createdAt:-1}).limit(200).lean();
 const ids=[...new Set(rows.flatMap(x=>[String(x.reporterId),String(x.hostId)]))];
 const people:any[]=ids.length?await userModel().find({_id:{$in:ids}}).select('profile.displayName').lean():[];
 const byId=new Map(people.map((x:any)=>[String(x._id),x]));
 return res.json({reports:rows.map(x=>({id:String(x._id),roomId:String(x.roomId),reporterId:String(x.reporterId),reporterName:(byId.get(String(x.reporterId)) as any)?.profile?.displayName||'Deleted user',hostId:String(x.hostId),hostName:(byId.get(String(x.hostId)) as any)?.profile?.displayName||'Deleted user',reason:x.reason,status:x.status,createdAt:x.createdAt||null}))});
});
router.patch('/live/reports/:id',access('reports:review'),async(req:AdminRequest,res)=>{
 const id=String(req.params.id),status=String(req.body.status||''),note=String(req.body.note||'').trim().slice(0,500);
 if(!mongoose.Types.ObjectId.isValid(id)||!['reviewed','dismissed'].includes(status))return res.status(400).json({error:'Invalid live report review'});
 const report:any=await AdminLiveReport.findById(id);if(!report)return res.status(404).json({error:'Live report not found'});
 report.status=status;report.reviewNote=note;report.reviewedBy=req.actorId||'';report.reviewedAt=new Date();await report.save();
 return res.json({ok:true,status});
});
router.post('/live/rooms/:id/terminate',access('reports:review'),async(req:AdminRequest,res)=>{
 const id=String(req.params.id);if(!mongoose.Types.ObjectId.isValid(id))return res.status(400).json({error:'Invalid live room'});
 const existing:any=await AdminLiveRoom.findOne({_id:id,status:'live'}).select('mediaProvider mediaRoomId');
 if(!existing)return res.status(404).json({error:'Active live room not found'});
 if(existing.mediaProvider==='livekit'&&existing.mediaRoomId&&liveKitConfigured()){try{await terminateLiveKitRoom(existing.mediaRoomId);}catch(error){console.error('[ADMIN LIVEKIT TERMINATION]',error);return res.status(502).json({error:'Could not terminate the LiveKit media room. Retry after checking the media server.'});}}
 const room:any=await AdminLiveRoom.findOneAndUpdate({_id:id,status:'live'},{$set:{status:'terminated',endedAt:new Date(),endedBy:req.actorId||'admin'}},{new:true});
 if(!room)return res.status(404).json({error:'Active live room not found'});
 await Promise.all([
  userModel().updateOne({_id:room.hostId},{$set:{'profile.isLive':false}}),
  AdminLiveParticipant.updateMany({roomId:room._id,status:'joined'},{$set:{status:'left',leftAt:new Date()}}),
  AdminLiveEvent.updateMany({roomId:room._id,status:'live'},{$set:{status:'ended',endedAt:new Date()}})
 ]);
 return res.json({ok:true,roomId:String(room._id),status:'terminated'});
});
router.get('/reports',access('reports:view'),async(req,res)=>{
  const status=String(req.query.status||'open');if(!['open','reviewing','resolved','dismissed','all'].includes(status))return res.status(400).json({error:'Invalid report status'});
  const filter:any=status==='all'?{}:{status};const rows:any[]=await DiscoverReport.find(filter).sort({createdAt:-1}).limit(200).lean();
  const ids=[...new Set(rows.flatMap(x=>[String(x.reporterId),String(x.targetUserId)]))];
  const people:any[]=await userModel().find({_id:{$in:ids}}).select('profile.displayName email isActive banUntil banReason').lean();const byId=new Map(people.map(x=>[String(x._id),x]));
  return res.json({reports:rows.map(x=>{const reporter:any=byId.get(String(x.reporterId)),target:any=byId.get(String(x.targetUserId));return{id:String(x._id),reporterId:String(x.reporterId),reporterName:reporter?.profile?.displayName||'Deleted user',targetUserId:String(x.targetUserId),targetName:target?.profile?.displayName||'Deleted user',targetActive:target?.isActive!==false,reason:x.reason,details:x.details||'',status:x.status,createdAt:x.createdAt||null,banUntil:target?.banUntil||null,banReason:target?.banReason||''};})});
});
router.patch('/reports/:id',access('reports:review'),async(req,res)=>{
  const id=String(req.params.id),status=String(req.body.status||''),action=String(req.body.action||'none'),note=String(req.body.note||'').trim().slice(0,500);
  if(!mongoose.Types.ObjectId.isValid(id))return res.status(400).json({error:'Invalid report id'});
  if(!['reviewing','resolved','dismissed'].includes(status))return res.status(400).json({error:'Invalid report status'});
  if(!['none','ban_24h','ban_7d','ban_permanent','unban'].includes(action))return res.status(400).json({error:'Invalid moderation action'});
  const report:any=await DiscoverReport.findById(id).lean();if(!report)return res.status(404).json({error:'Report not found'});
  const targetId=String(report.targetUserId);
  if(action!=='none'){
   const User=userModel();const update:any={};
   if(action==='unban'){update.isActive=true;update.banUntil=null;update.banReason='';}
   else{const mins=action==='ban_24h'?1440:action==='ban_7d'?10080:null;update.isActive=false;update.banUntil=mins?new Date(Date.now()+mins*60000):null;update.banReason=(note||'Admin report moderation').slice(0,500);}
   const changed=await User.updateOne({_id:targetId,$or:[{accountType:'user'},{accountType:{$exists:false}}]},{$set:update});if(!changed.matchedCount)return res.status(404).json({error:'Reported user not found'});
   if(action!=='unban')await mongoose.model('Session').deleteMany({userId:targetId});
  }
  await DiscoverReport.updateOne({_id:id},{$set:{status}});return res.json({ok:true,status,action});
});
router.get('/verification/requests',access('verification:view'),async(req,res)=>{
  const status=String(req.query.status||'pending');
  if(!['pending','verified','rejected','unverified','all'].includes(status))return res.status(400).json({error:'Invalid verification status'});
  const filter:any={$and:[{$or:[{accountType:'user'},{accountType:{$exists:false}}]}]};
  if(status!=='all')filter.$and.push({'verification.status':status});
  const users:any[]=await userModel().find(filter).select('profile verification createdAt email phone').sort({'verification.submittedAt':-1,createdAt:-1}).limit(100).lean();
  return res.json({requests:users.map(user=>({id:String(user._id),displayName:user.profile?.displayName||'Unnamed user',email:user.email||'',phone:user.phone||'',status:user.verification?.status||'unverified',submittedAt:user.verification?.submittedAt||null,reviewedAt:user.verification?.reviewedAt||null,reviewNote:user.verification?.reviewNote||''}))});
});
router.get('/verification/:id/photo/:kind',access('verification:view'),async(req,res)=>{
  const id=String(req.params.id),kind=String(req.params.kind);
  if(!mongoose.Types.ObjectId.isValid(id)||!['ordinary','live'].includes(kind))return res.status(400).json({error:'Invalid verification photo request'});
  const user:any=await userModel().findOne({_id:id,$or:[{accountType:'user'},{accountType:{$exists:false}}]}).select('verification').lean();
  if(!user)return res.status(404).json({error:'User not found'});
  const filePath=String(kind==='ordinary'?user.verification?.ordinaryPhotoPath:user.verification?.livePhotoPath||'');
  const base=process.env.DISCOVER_VERIFICATION_DIR||'/srv/acis-data/discover/verification-private';
  const resolved=requireVerificationPath(filePath,base);
  if(!resolved)return res.status(404).json({error:'Verification photo not found'});
  return res.sendFile(resolved,(error)=>{if(error&&!res.headersSent)res.status(404).json({error:'Verification photo not found'});});
});
router.patch('/verification/:id/review',access('verification:review'),async(req:AdminRequest,res)=>{
  try{
    const id=String(req.params.id),decision=String(req.body.decision||'');
    const note=String(req.body.note||'').trim();
    if(!mongoose.Types.ObjectId.isValid(id))return res.status(400).json({error:'Invalid user id'});
    if(!['verified','rejected'].includes(decision))return res.status(400).json({error:'Decision must be verified or rejected'});
    if(note.length>500)return res.status(400).json({error:'Review note must be 500 characters or less'});
    const update:any={status:decision,reviewedAt:new Date(),reviewedBy:req.actorId||'admin',reviewNote:note};
    const user:any=await userModel().findOneAndUpdate({_id:id,$or:[{accountType:'user'},{accountType:{$exists:false}}],'verification.status':'pending'},{$set:Object.fromEntries(Object.entries(update).map(([key,value])=>['verification.'+key,value]))},{new:true}).select('profile verification').lean();
    if(!user)return res.status(409).json({error:'Verification request was not found or is no longer pending'});
    return res.json({ok:true,request:{id:String(user._id),displayName:user.profile?.displayName||'Unnamed user',status:user.verification.status,reviewedAt:user.verification.reviewedAt,reviewNote:user.verification.reviewNote}});
  }catch(error){console.error('[VERIFICATION REVIEW ERROR]',error);return res.status(500).json({error:'Could not review verification request'});}
});
function requireVerificationPath(filePath:string,base:string){
  const resolved=resolve(filePath),root=resolve(base)+ '/';
  return resolved.startsWith(root)?resolved:null;
}
async function applyCoinAdjustment(ledger:any){
  const User=userModel();
  const Ledger=mongoose.model('DiscoverCoinTransaction');
  const userId=String(ledger.userId);
  const operationKey=String(ledger._id);
  const markerPath=`coinAppliedOps.${operationKey}`;
  const current:any=await User.findOne({_id:userId,$or:[{accountType:'user'},{accountType:{$exists:false}}]}).select('coinBalance '+markerPath).lean();
  if(!current){
    await Ledger.updateOne({_id:ledger._id,status:'pending'},{$set:{status:'rejected'}});
    return {status:'missing' as const};
  }
  const recorded=current.coinAppliedOps?.[operationKey];
  if(recorded!==undefined&&recorded!==null){
    await Ledger.updateOne({_id:ledger._id,status:'pending'},{$set:{balanceAfter:Number(recorded),status:'completed'}});
    return {status:'completed' as const,balance:Number(recorded)};
  }
  const condition:any={_id:userId,$or:[{accountType:'user'},{accountType:{$exists:false}}],[markerPath]:{$exists:false}};
  if(Number(ledger.amount)<0)condition.coinBalance={$gte:Math.abs(Number(ledger.amount))};
  const amount=Number(ledger.amount);
  const updated:any=await User.findOneAndUpdate(condition,[
    {$set:{
      coinBalance:{$add:[{$ifNull:['$coinBalance',0]},amount]},
      coinAppliedOps:{$mergeObjects:[
        {$ifNull:['$coinAppliedOps',{}]},
        {[operationKey]:{$add:[{$ifNull:['$coinBalance',0]},amount]}}
      ]}
    }}
  ],{returnDocument:'after',updatePipeline:true}).select('coinBalance coinAppliedOps').lean();
  if(updated){
    const balance=Number(updated.coinAppliedOps?.[operationKey]??updated.coinBalance??0);
    await Ledger.updateOne({_id:ledger._id,status:'pending'},{$set:{balanceAfter:balance,status:'completed'}});
    return {status:'completed' as const,balance};
  }
  const after:any=await User.findOne({_id:userId,$or:[{accountType:'user'},{accountType:{$exists:false}}]}).select('coinBalance '+markerPath).lean();
  const applied=after?.coinAppliedOps?.[operationKey];
  if(applied!==undefined&&applied!==null){
    await Ledger.updateOne({_id:ledger._id,status:'pending'},{$set:{balanceAfter:Number(applied),status:'completed'}});
    return {status:'completed' as const,balance:Number(applied)};
  }
  if(!after){
    await Ledger.updateOne({_id:ledger._id,status:'pending'},{$set:{status:'rejected'}});
    return {status:'missing' as const};
  }
  await Ledger.updateOne({_id:ledger._id,status:'pending'},{$set:{status:'rejected'}});
  return {status:'insufficient' as const};
}
router.post('/users/:id/coins',access('coins:adjust'),async(req:AdminRequest,res:Response)=>{
  const userId=String(req.params.id);
  if(!mongoose.Types.ObjectId.isValid(userId))return res.status(400).json({error:'Invalid user id'});
  const target=await userModel().findOne({_id:userId,$or:[{accountType:'user'},{accountType:{$exists:false}}]}).select('_id');
  if(!target)return res.status(404).json({error:'Normal user not found'});
  const amount=Number(req.body.amount),reason=String(req.body.reason||'').trim(),idempotencyKey=String(req.body.idempotencyKey||'');
  if(!Number.isSafeInteger(amount)||amount===0||Math.abs(amount)>1000000)return res.status(400).json({error:'Amount must be a non-zero whole number between -1,000,000 and 1,000,000'});
  if(!reason||reason.length>500)return res.status(400).json({error:'A reason of 1–500 characters is required'});
  if(!/^[a-f0-9-]{16,80}$/i.test(idempotencyKey))return res.status(400).json({error:'Invalid idempotency key'});
  const actorType=req.actorType||'admin';
  const actorId=req.actorId||'';
  if(!actorId)return res.status(401).json({error:'Admin session expired'});
  const Ledger=mongoose.model('DiscoverCoinTransaction');
  let ledger:any;
  try{
    ledger=await Ledger.create({userId,amount,type:'admin_adjustment',reason,source:'admin_panel',actorType,actorId,idempotencyKey,status:'pending'});
  }catch(error:any){
    if(error?.code!==11000)return res.status(500).json({error:'Could not create coin ledger entry'});
    ledger=await Ledger.findOne({userId,idempotencyKey}).lean();
    if(!ledger)return res.status(409).json({error:'This adjustment is already being processed. Refresh and retry with the same request.'});
    if(Number(ledger.amount)!==amount||String(ledger.reason)!==reason)return res.status(409).json({error:'This idempotency key was already used for a different adjustment.'});
    if(ledger.status==='completed')return res.json({ok:true,duplicate:true,balance:Number(ledger.balanceAfter),transactionId:String(ledger._id)});
    if(ledger.status==='rejected')return res.status(409).json({error:'This adjustment was rejected. Submit a new adjustment only after reviewing the balance.'});
  }
  const result=await applyCoinAdjustment(ledger);
  if(result.status==='missing')return res.status(404).json({error:'User not found'});
  if(result.status==='insufficient')return res.status(400).json({error:'Insufficient coin balance'});
  return res.json({ok:true,duplicate:ledger.status==='completed',balance:result.balance,transactionId:String(ledger._id)});
});
router.post('/users/:id/ban',access('users:ban'),async(req,res)=>{
  if(!mongoose.Types.ObjectId.isValid(String(req.params.id)))return res.status(400).json({error:'Invalid user id'});
  const minutes=req.body.durationMinutes===null?null:Number(req.body.durationMinutes);
  if(minutes!==null&&(!Number.isFinite(minutes)||minutes<1||minutes>525600))return res.status(400).json({error:'Ban duration must be between 1 minute and 365 days, or null for permanent'});
  const reason=String(req.body.reason||'Admin moderation').trim().slice(0,500);
  const banUntil=minutes===null?null:new Date(Date.now()+minutes*60000);
  const result=await userModel().updateOne({_id:String(req.params.id),$or:[{accountType:'user'},{accountType:{$exists:false}}]},{$set:{isActive:false,banUntil,banReason:reason}});
  if(!result.matchedCount)return res.status(404).json({error:'User not found'});
  res.json({ok:true,banUntil,permanent:minutes===null});
});
router.delete('/users/:id',access('users:delete'),async(req,res)=>{
  const userId=String(req.params.id);
  if(!mongoose.Types.ObjectId.isValid(userId))return res.status(400).json({error:'Invalid user id'});
  try{
    const User=userModel();
    const user:any=await User.findOne({_id:userId,$or:[{accountType:'user'},{accountType:{$exists:false}}]}).select('profile.avatarUrl verification.ordinaryPhotoPath verification.livePhotoPath').lean();
    if(!user)return res.status(404).json({error:'User not found'});
    // Disable the account first so it cannot be used while cleanup runs.
    await User.updateOne({_id:userId,$or:[{accountType:'user'},{accountType:{$exists:false}}]},{$set:{isActive:false}});
    await mongoose.model('Session').deleteMany({userId});
    await mongoose.model('DiscoverCoinTransaction').deleteMany({userId});
    if(mongoose.models.DiscoverGuestUsage)await mongoose.model('DiscoverGuestUsage').deleteMany({userId});
    await User.deleteOne({_id:userId,$or:[{accountType:'user'},{accountType:{$exists:false}}]});
    onUserDeleted?.(userId);
    const avatar=String(user.profile?.avatarUrl||'');
    const match=avatar.match(/^\/api\/uploads\/([a-f0-9]{32}\.(?:jpg|png|webp))$/i);
    if(match){
      const uploadDir=process.env.DISCOVER_UPLOAD_DIR||'/srv/acis-data/discover/uploads';
      await unlink(uploadDir+'/'+match[1]).catch(()=>undefined);
    }
    const verificationBase=process.env.DISCOVER_VERIFICATION_DIR||'/srv/acis-data/discover/verification-private';
    for(const privatePath of [user.verification?.ordinaryPhotoPath,user.verification?.livePhotoPath]){
      const safePath=requireVerificationPath(String(privatePath||''),verificationBase);
      if(safePath)await unlink(safePath).catch(()=>undefined);
    }
    return res.json({ok:true,deleted:true});
  }catch{
    return res.status(500).json({error:'Could not completely delete user. Check server logs and account state.'});
  }
});
router.post('/users/:id/unban',access('users:unban'),async(req,res)=>{
  if(!mongoose.Types.ObjectId.isValid(String(req.params.id)))return res.status(400).json({error:'Invalid user id'});
  const result=await userModel().updateOne({_id:String(req.params.id),$or:[{accountType:'user'},{accountType:{$exists:false}}]},{$set:{isActive:true,banUntil:null,banReason:''}});
  if(!result.matchedCount)return res.status(404).json({error:'User not found'});
  res.json({ok:true});
});
// Guest settings are Super Admin-only. Staff permissions never grant access here.
router.get('/guest-settings',requireAdmin,async(_req,res)=>{
  try{
    const settings:any=await GuestSettings.findOneAndUpdate(
      {key:'global'},
      {$setOnInsert:{key:'global'}},
      {new:true,upsert:true,setDefaultsOnInsert:true}
    ).lean();
    return res.json({settings});
  }catch(error){
    console.error('[GUEST SETTINGS LOAD ERROR]',error);
    return res.status(500).json({error:'Could not load Guest Settings'});
  }
});

router.put('/guest-settings',requireAdmin,async(req,res)=>{
  try{
    const body=req.body||{};
    const update:any={};

    if(body.guestEnabled!==undefined){
      if(typeof body.guestEnabled!=='boolean')
        return res.status(400).json({error:'guestEnabled must be boolean'});
      update.guestEnabled=body.guestEnabled;
    }

    if(body.upgradeEnabled!==undefined){
      if(typeof body.upgradeEnabled!=='boolean')
        return res.status(400).json({error:'upgradeEnabled must be boolean'});
      update.upgradeEnabled=body.upgradeEnabled;
    }

    if(body.permissions!==undefined){
      if(!body.permissions||typeof body.permissions!=='object'||Array.isArray(body.permissions))
        return res.status(400).json({error:'permissions must be an object'});
      for(const key of Object.keys(body.permissions)){
        if(!(GUEST_PERMISSION_KEYS as readonly string[]).includes(key))
          return res.status(400).json({error:'Unknown Guest permission: '+key});
        if(typeof body.permissions[key]!=='boolean')
          return res.status(400).json({error:'Every Guest permission must be boolean'});
        update['permissions.'+key]=body.permissions[key];
      }
    }

    for(const [key,bounds] of Object.entries(GUEST_LIMITS)){
      if(body[key]===undefined)continue;
      const value=body[key];
      if(typeof value!=='number'||!Number.isInteger(value)||
         value<bounds.min||value>bounds.max)
        return res.status(400).json({error:'Invalid value for '+key});
      update[key]=value;
    }

    if(!Object.keys(update).length)
      return res.status(400).json({error:'No valid Guest Settings changes supplied'});

    const settings:any=await GuestSettings.findOneAndUpdate(
      {key:'global'},
      {$set:update,$setOnInsert:{key:'global'}},
      {new:true,upsert:true,runValidators:true,setDefaultsOnInsert:true}
    ).lean();

    return res.json({ok:true,settings});
  }catch(error){
    console.error('[GUEST SETTINGS SAVE ERROR]',error);
    return res.status(500).json({error:'Could not save Guest Settings'});
  }
});


router.get('/guest-users',requireAdmin,async(_req,res)=>{
  try{
    const User=userModel();
    const guests:any[]=await User.find({accountType:'guest'}).select('profile isActive guestExpiresAt createdAt').sort({createdAt:-1}).limit(200).lean();
    const Wallet=mongoose.models.DiscoverGuestWallet;
    const ids=guests.map(user=>user._id);
    const wallets:any[]=Wallet&&ids.length?await Wallet.find({userId:{$in:ids}}).select('userId balance').lean():[];
    const balances=new Map(wallets.map(wallet=>[String(wallet.userId),Number(wallet.balance||0)]));
    return res.json({guests:guests.map(user=>({id:String(user._id),displayName:user.profile?.displayName||'Guest',isActive:user.isActive!==false,expiresAt:user.guestExpiresAt||null,createdAt:user.createdAt||null,balance:balances.get(String(user._id))||0}))});
  }catch(error){
    console.error('[GUEST USERS LOAD ERROR]',error);
    return res.status(500).json({error:'Could not load Guest accounts'});
  }
});

router.post('/guest-wallets/:id/coins',requireAdmin,async(req,res)=>{
  const userId=String(req.params.id||'');
  if(!mongoose.Types.ObjectId.isValid(userId))return res.status(400).json({error:'Invalid Guest user id'});
  const amount=Number(req.body.amount);
  const reason=String(req.body.reason||'').trim();
  const idempotencyKey=String(req.body.idempotencyKey||'');
  if(!Number.isSafeInteger(amount)||amount===0||Math.abs(amount)>1000000)return res.status(400).json({error:'Amount must be a non-zero whole number up to 1,000,000'});
  if(!reason||reason.length>300)return res.status(400).json({error:'A reason of 1–300 characters is required'});
  if(!/^[a-f0-9-]{16,80}$/i.test(idempotencyKey))return res.status(400).json({error:'Invalid idempotency key'});
  const guest=await userModel().findOne({_id:userId,accountType:'guest'}).select('_id');
  if(!guest)return res.status(404).json({error:'Guest account not found'});
  const Wallet=mongoose.model('DiscoverGuestWallet');
  const Ledger=mongoose.model('DiscoverGuestCoinTransaction');
  const prior:any=await Ledger.findOne({userId,idempotencyKey}).lean();
  if(prior)return res.json({ok:true,duplicate:true,balance:Number(prior.balanceAfter),transactionId:String(prior._id)});
  const markerPath='appliedOps.'+idempotencyKey;
  let wallet:any;
  try{
    const filter:any={userId,[markerPath]:{$exists:false}};
    if(amount<0)filter.balance={$gte:Math.abs(amount)};
    wallet=await Wallet.findOneAndUpdate(
      filter,
      {$inc:{balance:amount},$set:{[markerPath]:{amount,reason,at:new Date()}},$setOnInsert:{userId}},
      {new:true,upsert:amount>0,setDefaultsOnInsert:true,runValidators:true}
    ).lean();
    if(!wallet){
      const current:any=await Wallet.findOne({userId}).lean();
      if(current?.appliedOps&&Object.prototype.hasOwnProperty.call(current.appliedOps,idempotencyKey)){
        const duplicate:any=await Ledger.findOne({userId,idempotencyKey}).lean();
        if(duplicate)return res.json({ok:true,duplicate:true,balance:Number(duplicate.balanceAfter),transactionId:String(duplicate._id)});
        return res.status(409).json({error:'This adjustment is already being processed. Refresh the Guest wallet before retrying.'});
      }
      return res.status(400).json({error:'Insufficient Guest coin balance'});
    }
    const transaction:any=await Ledger.create({userId,amount,balanceAfter:Number(wallet.balance),type:amount>0?'admin_credit':'admin_debit',description:reason,idempotencyKey});
    return res.json({ok:true,balance:Number(wallet.balance),transactionId:String(transaction._id)});
  }catch(error:any){
    if(error?.code===11000){
      const [duplicate,current]:any=await Promise.all([
        Ledger.findOne({userId,idempotencyKey}).lean(),
        Wallet.findOne({userId}).lean()
      ]);
      if(duplicate)return res.json({ok:true,duplicate:true,balance:Number(duplicate.balanceAfter),transactionId:String(duplicate._id)});
      if(current?.appliedOps&&Object.prototype.hasOwnProperty.call(current.appliedOps,idempotencyKey))
        return res.status(409).json({error:'This adjustment is already being processed. Refresh the Guest wallet before retrying.'});
    }
    console.error('[GUEST COIN ADJUSTMENT ERROR]',error);
    return res.status(500).json({error:'Guest coin adjustment failed; verify wallet before retrying'});
  }
});

export default router;
