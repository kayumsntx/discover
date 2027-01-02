import {Router,Request,Response,NextFunction} from 'express';
import mongoose,{Schema,Types} from 'mongoose';
import {getGiftSettings,getGuestSettings,getPlatformSettings} from './admin.js';
import {liveKitConfigured,liveKitToken,terminateLiveKitRoom} from './livekit.js';

type AuthRequest=Request&{userId?:Types.ObjectId;accountType?:string};
type Middleware=(req:any,res:Response,next:NextFunction)=>unknown;
const GiftCatalogSchema=new Schema({id:{type:String,required:true,unique:true},name:{type:String,required:true},emoji:{type:String,required:true},coinCost:{type:Number,required:true},active:{type:Boolean,default:true},sortOrder:{type:Number,default:0}},{timestamps:true,collection:'discovergiftcatalog'});
const GiftCatalog=mongoose.models.DiscoverGiftCatalog||mongoose.model('DiscoverGiftCatalog',GiftCatalogSchema);
const DEFAULT_GIFTS=[{id:'rose',name:'Rose',emoji:'🌹',coinCost:5},{id:'heart',name:'Heart',emoji:'💖',coinCost:10},{id:'coffee',name:'Coffee',emoji:'☕',coinCost:20},{id:'crown',name:'Crown',emoji:'👑',coinCost:100},{id:'diamond',name:'Diamond',emoji:'💎',coinCost:500}];
async function getGifts(){if(await GiftCatalog.countDocuments()===0){try{await GiftCatalog.insertMany(DEFAULT_GIFTS.map((g,i)=>({...g,active:true,sortOrder:i})),{ordered:false});}catch{}}return GiftCatalog.find({active:true}).sort({sortOrder:1,name:1}).lean();}
const FollowSchema=new Schema({followerId:{type:Schema.Types.ObjectId,required:true},followingId:{type:Schema.Types.ObjectId,required:true}},{timestamps:true,collection:'discoverfollows'});
FollowSchema.index({followerId:1,followingId:1},{unique:true});
FollowSchema.index({followingId:1,createdAt:-1});
const Follow=mongoose.models.DiscoverFollow||mongoose.model('DiscoverFollow',FollowSchema);
const GuestWalletSchema=new Schema({userId:{type:Schema.Types.ObjectId,required:true,unique:true},balance:{type:Number,default:0,min:0},appliedOps:{type:Schema.Types.Mixed,default:{}}},{timestamps:true,collection:'discoverguestwallets'});
const GuestWallet=mongoose.models.DiscoverGuestWallet||mongoose.model('DiscoverGuestWallet',GuestWalletSchema);
const DiamondTransaction=mongoose.models.DiscoverDiamondTransaction||mongoose.model('DiscoverDiamondTransaction',new Schema({userId:{type:Schema.Types.ObjectId,required:true},amount:{type:Number,required:true},balanceAfter:{type:Number,required:true},type:{type:String,required:true},reason:{type:String,required:true},idempotencyKey:{type:String,required:true},actorType:{type:String,required:true},actorId:{type:String,required:true},status:{type:String,default:'pending'}},{timestamps:true,collection:'discoverdiamondtransactions',strict:false}));
const GiftEventSchema=new Schema({senderId:{type:Schema.Types.ObjectId,required:true,index:true},recipientId:{type:Schema.Types.ObjectId,required:true,index:true},giftId:{type:String,required:true},giftName:{type:String,required:true},quantity:{type:Number,required:true,min:1,max:20},totalCoins:{type:Number,required:true},diamondReward:{type:Number,default:0},settlementStatus:{type:String,enum:['pending','settled'],default:'pending'},senderType:{type:String,enum:['user','guest'],required:true},idempotencyKey:{type:String,required:true}},{timestamps:true,collection:'discovergiftevents'});
GiftEventSchema.index({senderId:1,idempotencyKey:1},{unique:true});
const GiftEvent=mongoose.models.DiscoverGiftEvent||mongoose.model('DiscoverGiftEvent',GiftEventSchema);
const GuestCoinTransactionSchema=new Schema({userId:{type:Schema.Types.ObjectId,required:true,index:true},amount:{type:Number,required:true},balanceAfter:{type:Number,required:true},type:{type:String,enum:['gift_sent','admin_credit','admin_debit'],required:true},referenceId:{type:String,default:''},description:{type:String,required:true,maxlength:300},idempotencyKey:{type:String,required:true}},{timestamps:true,collection:'discoverguestcointransactions'});
GuestCoinTransactionSchema.index({userId:1,idempotencyKey:1},{unique:true});
const GuestCoinTransaction=mongoose.models.DiscoverGuestCoinTransaction||mongoose.model('DiscoverGuestCoinTransaction',GuestCoinTransactionSchema);
const NotificationSchema=new Schema({userId:{type:Schema.Types.ObjectId,required:true,index:true},actorId:{type:Schema.Types.ObjectId,required:true},type:{type:String,enum:['new_follower','gift_received','live_event_started','live_started'],required:true},message:{type:String,required:true,maxlength:200},readAt:{type:Date,default:null}},{timestamps:true,collection:'discovernotifications'});
NotificationSchema.index({userId:1,createdAt:-1});
const Notification=mongoose.models.DiscoverNotification||mongoose.model('DiscoverNotification',NotificationSchema);
const BlockSchema=new Schema({blockerId:{type:Schema.Types.ObjectId,required:true},blockedId:{type:Schema.Types.ObjectId,required:true}},{timestamps:true,collection:'discoverblocks'});
BlockSchema.index({blockerId:1,blockedId:1},{unique:true});
BlockSchema.index({blockedId:1,createdAt:-1});
const Block=mongoose.models.DiscoverBlock||mongoose.model('DiscoverBlock',BlockSchema);
const ReportSchema=new Schema({reporterId:{type:Schema.Types.ObjectId,required:true,index:true},targetUserId:{type:Schema.Types.ObjectId,required:true,index:true},reason:{type:String,enum:['spam','harassment','hate','nudity','impersonation','scam','underage','other'],required:true},details:{type:String,default:'',maxlength:1000},status:{type:String,enum:['open','reviewing','resolved','dismissed'],default:'open',index:true}},{timestamps:true,collection:'discoverreports'});
ReportSchema.index({reporterId:1,targetUserId:1,createdAt:-1});
const Report=mongoose.models.DiscoverReport||mongoose.model('DiscoverReport',ReportSchema);




const CatalogListingSchema=new Schema({title:{type:String,required:true,trim:true,minlength:3,maxlength:100},slug:{type:String,required:true,unique:true,lowercase:true,trim:true},description:{type:String,required:true,trim:true,maxlength:2000},category:{type:String,enum:['app','website','tool'],required:true,index:true},targetUrl:{type:String,required:true,maxlength:2048},imageUrl:{type:String,default:'',maxlength:2048},tags:{type:[String],default:[]},active:{type:Boolean,default:true,index:true},sortOrder:{type:Number,default:0}},{timestamps:true,collection:'discovercataloglistings'});
CatalogListingSchema.index({active:1,category:1,sortOrder:1,createdAt:-1});
CatalogListingSchema.index({title:'text',description:'text',tags:'text'});
const CatalogListing=mongoose.models.DiscoverCatalogListing||mongoose.model('DiscoverCatalogListing',CatalogListingSchema);
const CatalogBookmarkSchema=new Schema({listingId:{type:Schema.Types.ObjectId,required:true},userId:{type:Schema.Types.ObjectId,required:true}},{timestamps:true,collection:'discovercatalogbookmarks'});
CatalogBookmarkSchema.index({listingId:1,userId:1},{unique:true});CatalogBookmarkSchema.index({userId:1,createdAt:-1});
const CatalogBookmark=mongoose.models.DiscoverCatalogBookmark||mongoose.model('DiscoverCatalogBookmark',CatalogBookmarkSchema);
const CatalogReviewSchema=new Schema({listingId:{type:Schema.Types.ObjectId,required:true,index:true},userId:{type:Schema.Types.ObjectId,required:true,index:true},rating:{type:Number,required:true,min:1,max:5},comment:{type:String,default:'',trim:true,maxlength:1000}},{timestamps:true,collection:'discovercatalogreviews'});
CatalogReviewSchema.index({listingId:1,userId:1},{unique:true});CatalogReviewSchema.index({listingId:1,createdAt:-1});
const CatalogReview=mongoose.models.DiscoverCatalogReview||mongoose.model('DiscoverCatalogReview',CatalogReviewSchema);
function catalogCard(row:any,bookmarkIds:Set<string>,rating:any={average:0,count:0}){return{id:String(row._id),title:row.title,slug:row.slug,description:row.description,category:row.category,targetUrl:row.targetUrl,imageUrl:row.imageUrl||'',tags:row.tags||[],bookmarked:bookmarkIds.has(String(row._id)),averageRating:Number(rating.average||0),reviewCount:Number(rating.count||0)};}

const AdCampaign=mongoose.models.DiscoverAdCampaign||mongoose.model('DiscoverAdCampaign',new Schema({title:{type:String,required:true},body:{type:String,default:''},imageUrl:{type:String,default:''},targetUrl:{type:String,required:true},placement:{type:String,default:'discover'},active:{type:Boolean,default:true},priority:{type:Number,default:0},startsAt:{type:Date,default:null},endsAt:{type:Date,default:null},impressions:{type:Number,default:0},clicks:{type:Number,default:0}},{timestamps:true,collection:'discoveradcampaigns',strict:false}));
const AgentSchema=new Schema({userId:{type:Schema.Types.ObjectId,required:true,unique:true,index:true},status:{type:String,enum:['pending','approved','rejected','suspended'],default:'pending',index:true},code:{type:String,unique:true,sparse:true,uppercase:true},commissionRate:{type:Number,default:10,min:0,max:100},applicationMessage:{type:String,default:'',maxlength:1000},reviewNote:{type:String,default:'',maxlength:500},referralCount:{type:Number,default:0,min:0},commissionBalance:{type:Number,default:0,min:0},approvedAt:{type:Date,default:null}},{timestamps:true,collection:'discoveragents'});

const AgentCommissionTransactionSchema=new Schema({agentId:{type:Schema.Types.ObjectId,required:true,index:true},amount:{type:Number,required:true},balanceAfter:{type:Number,required:true},reason:{type:String,required:true,maxlength:500},idempotencyKey:{type:String,required:true},actorId:{type:String,required:true},source:{type:String,default:'admin_adjustment'},referenceId:{type:String,default:''},status:{type:String,enum:['pending','completed','rejected'],default:'pending'}},{timestamps:true,collection:'discoveragentcommissiontransactions'});
AgentCommissionTransactionSchema.index({agentId:1,idempotencyKey:1},{unique:true});
const AgentCommissionTransaction=mongoose.models.DiscoverAgentCommissionTransaction||mongoose.model('DiscoverAgentCommissionTransaction',AgentCommissionTransactionSchema);
const Agent=mongoose.models.DiscoverAgent||mongoose.model('DiscoverAgent',AgentSchema);
const SupportTicketSchema=new Schema({userId:{type:Schema.Types.ObjectId,required:true,index:true},subject:{type:String,required:true,trim:true,maxlength:120},category:{type:String,enum:['general','account','payment','safety','technical'],default:'general'},status:{type:String,enum:['open','in_progress','waiting_user','closed'],default:'open',index:true},assignedTo:{type:Schema.Types.ObjectId,default:null},lastMessageAt:{type:Date,default:Date.now}},{timestamps:true,collection:'discoversupporttickets'});
SupportTicketSchema.index({userId:1,lastMessageAt:-1});
const SupportTicket=mongoose.models.DiscoverSupportTicket||mongoose.model('DiscoverSupportTicket',SupportTicketSchema);
const SupportMessageSchema=new Schema({ticketId:{type:Schema.Types.ObjectId,required:true,index:true},senderType:{type:String,enum:['user','admin','staff'],required:true},senderId:{type:String,required:true},text:{type:String,required:true,trim:true,maxlength:2000},readAt:{type:Date,default:null}},{timestamps:true,collection:'discoversupportmessages'});
SupportMessageSchema.index({ticketId:1,createdAt:1});
const SupportMessage=mongoose.models.DiscoverSupportMessage||mongoose.model('DiscoverSupportMessage',SupportMessageSchema);
const ProfileVisitSchema=new Schema({viewerId:{type:Schema.Types.ObjectId,required:true},profileId:{type:Schema.Types.ObjectId,required:true},lastViewedAt:{type:Date,default:Date.now}},{timestamps:true,collection:'discoverprofilevisits'});
ProfileVisitSchema.index({viewerId:1,profileId:1},{unique:true});
ProfileVisitSchema.index({profileId:1,lastViewedAt:-1});
const ProfileVisit=mongoose.models.DiscoverProfileVisit||mongoose.model('DiscoverProfileVisit',ProfileVisitSchema);
export async function recordProfileVisit(viewerId:string,profileId:string){
 if(!validId(viewerId)||!validId(profileId)||viewerId===profileId)return;
 const blocked=await Block.exists({$or:[{blockerId:viewerId,blockedId:profileId},{blockerId:profileId,blockedId:viewerId}]});
 if(blocked)return;
 const now=new Date();
 await ProfileVisit.updateOne({viewerId,profileId},{$set:{lastViewedAt:now},$setOnInsert:{viewerId,profileId}},{upsert:true});
}

const User=mongoose.models.User||mongoose.model('User',new Schema({accountType:String,profile:Schema.Types.Mixed,coinBalance:{type:Number,default:0}},{strict:false}));
const CoinTransaction=mongoose.models.DiscoverCoinTransaction||mongoose.model('DiscoverCoinTransaction',new Schema({userId:Schema.Types.ObjectId,amount:Number,balanceAfter:Number,type:String,reason:String,source:String,actorType:String,actorId:String,idempotencyKey:String,status:String},{strict:false}));

const LiveRoomSchema=new Schema({
 hostId:{type:Schema.Types.ObjectId,required:true,index:true},title:{type:String,required:true,maxlength:80},
 category:{type:String,default:'General',maxlength:40},status:{type:String,enum:['live','ended','terminated'],default:'live',index:true},
 startedAt:{type:Date,default:Date.now},endedAt:{type:Date,default:null},endedBy:{type:String,default:''},
 mediaProvider:{type:String,default:'not_configured'},mediaRoomId:{type:String,default:''}
},{timestamps:true,collection:'discoverliverooms'});
LiveRoomSchema.index({hostId:1,status:1});
const LiveRoom=mongoose.models.DiscoverLiveRoom||mongoose.model('DiscoverLiveRoom',LiveRoomSchema);
const LiveParticipantSchema=new Schema({
 roomId:{type:Schema.Types.ObjectId,required:true,index:true},userId:{type:Schema.Types.ObjectId,required:true,index:true},
 joinedAt:{type:Date,default:Date.now},lastSeenAt:{type:Date,default:Date.now},leftAt:{type:Date,default:null},status:{type:String,enum:['joined','left'],default:'joined'}
},{timestamps:true,collection:'discoverliveparticipants'});
LiveParticipantSchema.index({roomId:1,userId:1},{unique:true});
const LiveParticipant=mongoose.models.DiscoverLiveParticipant||mongoose.model('DiscoverLiveParticipant',LiveParticipantSchema);
const LiveReportSchema=new Schema({
 roomId:{type:Schema.Types.ObjectId,required:true,index:true},reporterId:{type:Schema.Types.ObjectId,required:true,index:true},
 hostId:{type:Schema.Types.ObjectId,required:true,index:true},reason:{type:String,required:true,maxlength:500},
 status:{type:String,enum:['pending','reviewed','dismissed'],default:'pending',index:true},reviewNote:{type:String,default:''},reviewedBy:{type:String,default:''},reviewedAt:{type:Date,default:null}
},{timestamps:true,collection:'discoverlivereports'});
const LiveReport=mongoose.models.DiscoverLiveReport||mongoose.model('DiscoverLiveReport',LiveReportSchema);
const LiveEventSchema=new Schema({
 hostId:{type:Schema.Types.ObjectId,required:true,index:true},
 title:{type:String,required:true,maxlength:80},
 category:{type:String,default:'General',maxlength:40},
 description:{type:String,default:'',maxlength:500},
 scheduledAt:{type:Date,required:true,index:true},
 status:{type:String,enum:['scheduled','starting','live','ended','cancelled','expired'],default:'scheduled',index:true},
 roomId:{type:Schema.Types.ObjectId,default:null,index:true},
 startedAt:{type:Date,default:null},
 endedAt:{type:Date,default:null}
},{timestamps:true,collection:'discoverliveevents'});
LiveEventSchema.index({status:1,scheduledAt:1});
LiveEventSchema.index({hostId:1,status:1});
const LiveEvent=mongoose.models.DiscoverLiveEvent||mongoose.model('DiscoverLiveEvent',LiveEventSchema);

function validId(value:string){return Types.ObjectId.isValid(value);}
export default function createFeatureRouter(auth:Middleware,guestPermission:(key:string)=>Middleware){
 const router=Router();
 router.get('/follows/:userId/status',auth,async(req:AuthRequest,res)=>{
  const target=String(req.params.userId||'');
  if(!validId(target))return res.status(400).json({error:'Invalid user id'});
  if(target===String(req.userId))return res.json({following:false,isSelf:true});
  const [following,counts]=await Promise.all([
   Follow.exists({followerId:req.userId,followingId:target}),
   Promise.all([Follow.countDocuments({followerId:target}),Follow.countDocuments({followingId:target})])
  ]);
  return res.json({following:!!following,followers:counts[1],followingCount:counts[0]});
 });
 router.post('/follows/:userId',auth,guestPermission('follow'),async(req:AuthRequest,res)=>{
  const target=String(req.params.userId||'');
  if(!validId(target)||target===String(req.userId))return res.status(400).json({error:'Invalid follow target'});
  const blocked=await Block.exists({$or:[{blockerId:req.userId,blockedId:target},{blockerId:target,blockedId:req.userId}]});
  if(blocked)return res.status(403).json({error:'You cannot follow a user when either account has blocked the other'});
  const account=await User.findOne({_id:target,accountType:{$ne:'guest'}}).select('_id');
  if(!account)return res.status(404).json({error:'User not found'});
  let created=false;
  try{await Follow.create({followerId:req.userId,followingId:target});created=true;}
  catch(error:any){if(error?.code!==11000)throw error;}
  const followers=await Follow.countDocuments({followingId:target});
  if(created){const actor:any=await User.findById(req.userId).select('profile.displayName').lean();await Notification.create({userId:target,actorId:req.userId,type:'new_follower',message:(actor?.profile?.displayName||'Someone')+' started following you'});}
  return res.status(created?201:200).json({ok:true,following:true,duplicate:!created,followers});
 });
 router.delete('/follows/:userId',auth,guestPermission('follow'),async(req:AuthRequest,res)=>{
  const target=String(req.params.userId||'');
  if(!validId(target))return res.status(400).json({error:'Invalid user id'});
  await Follow.deleteOne({followerId:req.userId,followingId:target});
  return res.json({ok:true,following:false});
 });
 router.get('/follows',auth,async(req:AuthRequest,res)=>{
  const kind=String(req.query.type||'followers');
  if(!['followers','following'].includes(kind))return res.status(400).json({error:'type must be followers or following'});
  const filter=kind==='followers'?{followingId:req.userId}:{followerId:req.userId};
  const rows=await Follow.find(filter).sort({createdAt:-1}).limit(100).lean();
  const ids=rows.map((row:any)=>kind==='followers'?row.followerId:row.followingId);
  const users=await User.find({_id:{$in:ids},accountType:{$ne:'guest'}}).select('profile').lean();
  return res.json({users:users.map((u:any)=>({id:String(u._id),displayName:u.profile?.displayName||'',avatarUrl:u.profile?.avatarUrl||''}))});
 });
 router.get('/notifications',auth,async(req:AuthRequest,res)=>{
  const rows=await Notification.find({userId:req.userId}).sort({createdAt:-1}).limit(50).lean();
  const actorIds=[...new Set(rows.map((row:any)=>String(row.actorId)))];
  const actors=await User.find({_id:{$in:actorIds}}).select('profile.displayName profile.avatarUrl').lean();
  const byId=new Map(actors.map((u:any)=>[String(u._id),u]));
  return res.json({notifications:rows.map((row:any)=>{const actor:any=byId.get(String(row.actorId));return{id:String(row._id),type:row.type,message:row.message,actorId:String(row.actorId),actorName:actor?.profile?.displayName||'Discover user',avatarUrl:actor?.profile?.avatarUrl||'',read:!!row.readAt,createdAt:row.createdAt||null};}),unread:rows.filter((row:any)=>!row.readAt).length});
 });
 router.patch('/notifications/read',auth,async(req:AuthRequest,res)=>{
  const ids=Array.isArray(req.body.ids)?req.body.ids.filter((id:any)=>validId(String(id))).map(String):[];
  const filter:any={userId:req.userId,readAt:null};
  if(ids.length)filter._id={$in:ids};
  const result=await Notification.updateMany(filter,{$set:{readAt:new Date()}});
  return res.json({ok:true,updated:result.modifiedCount||0});
 });
 router.get('/profile-visits',auth,async(req:AuthRequest,res)=>{
  if(req.accountType==='guest')return res.json({visits:[]});
  const rows=await ProfileVisit.find({profileId:req.userId,lastViewedAt:{$gte:new Date(Date.now()-90*24*60*60*1000)}}).sort({lastViewedAt:-1}).limit(100).lean();
  const ids=rows.map((row:any)=>row.viewerId);
  const blocked=await Block.find({$or:[{blockerId:req.userId,blockedId:{$in:ids}},{blockerId:{$in:ids},blockedId:req.userId}]}).select('blockerId blockedId').lean();
  const hidden=new Set(blocked.map((row:any)=>String(row.blockerId)===String(req.userId)?String(row.blockedId):String(row.blockerId)));
  const visible=rows.filter((row:any)=>!hidden.has(String(row.viewerId)));
  const users=await User.find({_id:{$in:visible.map((row:any)=>row.viewerId)},accountType:{$ne:'guest'},isActive:{$ne:false}}).select('profile').lean();
  const byId=new Map(users.map((u:any)=>[String(u._id),u]));
  return res.json({visits:visible.flatMap((row:any)=>{const u:any=byId.get(String(row.viewerId));return u?[{id:String(u._id),displayName:u.profile?.displayName||'Discover user',avatarUrl:u.profile?.avatarUrl||'',lastViewedAt:row.lastViewedAt}]:[];})});
 });
 router.get('/blocks',auth,async(req:AuthRequest,res)=>{
  const rows=await Block.find({blockerId:req.userId}).sort({createdAt:-1}).limit(100).lean();
  const ids=rows.map((row:any)=>row.blockedId);
  const users=await User.find({_id:{$in:ids}}).select('profile.displayName profile.avatarUrl').lean();
  const byId=new Map(users.map((u:any)=>[String(u._id),u]));
  return res.json({users:rows.map((row:any)=>{const u:any=byId.get(String(row.blockedId));return{id:String(row.blockedId),displayName:u?.profile?.displayName||'Discover user',avatarUrl:u?.profile?.avatarUrl||''};})});
 });
 router.post('/blocks/:userId',auth,async(req:AuthRequest,res)=>{
  const target=String(req.params.userId||'');
  if(!validId(target)||target===String(req.userId))return res.status(400).json({error:'Invalid block target'});
  const exists=await User.exists({_id:target,accountType:{$ne:'guest'}});
  if(!exists)return res.status(404).json({error:'User not found'});
  await Block.updateOne({blockerId:req.userId,blockedId:target},{$setOnInsert:{blockerId:req.userId,blockedId:target}},{upsert:true});
  await Follow.deleteMany({$or:[{followerId:req.userId,followingId:target},{followerId:target,followingId:req.userId}]});
  return res.json({ok:true,blocked:true});
 });
 router.delete('/blocks/:userId',auth,async(req:AuthRequest,res)=>{
  const target=String(req.params.userId||'');if(!validId(target))return res.status(400).json({error:'Invalid user id'});
  await Block.deleteOne({blockerId:req.userId,blockedId:target});return res.json({ok:true,blocked:false});
 });
 router.post('/reports',auth,async(req:AuthRequest,res)=>{
  const target=String(req.body.userId||''),reason=String(req.body.reason||''),details=String(req.body.details||'').trim().slice(0,1000);
  const allowed=['spam','harassment','hate','nudity','impersonation','scam','underage','other'];
  if(!validId(target)||target===String(req.userId))return res.status(400).json({error:'Invalid report target'});
  if(!allowed.includes(reason))return res.status(400).json({error:'Choose a valid report reason'});
  if(!await User.exists({_id:target,accountType:{$ne:'guest'}}))return res.status(404).json({error:'User not found'});
  const recent=await Report.exists({reporterId:req.userId,targetUserId:target,createdAt:{$gte:new Date(Date.now()-24*60*60*1000)}});
  if(recent)return res.status(409).json({error:'You have already reported this user in the last 24 hours'});
  const report=await Report.create({reporterId:req.userId,targetUserId:target,reason,details});
  return res.status(201).json({ok:true,reportId:String(report._id),message:'Report submitted for Admin review'});
 });
 router.get('/gifts',auth,guestPermission('gifts'),async(_req,res)=>{const items=await getGifts();return res.json({gifts:items.map((g:any)=>({id:g.id,name:g.name,emoji:g.emoji,coinCost:g.coinCost}))});});
 router.get('/wallet',auth,guestPermission('coins'),async(req:AuthRequest,res)=>{
  if(req.accountType==='guest'){
   const wallet:any=await GuestWallet.findOneAndUpdate({userId:req.userId},{$setOnInsert:{userId:req.userId,balance:0}},{new:true,upsert:true,setDefaultsOnInsert:true}).lean();
   const transactions=await GuestCoinTransaction.find({userId:req.userId}).sort({createdAt:-1}).limit(50).lean();
   return res.json({accountType:'guest',balance:Number(wallet.balance||0),transactions});
  }
  const user:any=await User.findById(req.userId).select('coinBalance').lean();
  const transactions=await CoinTransaction.find({userId:req.userId,status:'completed'}).sort({createdAt:-1}).limit(50).lean();
  return res.json({accountType:'user',balance:Number(user?.coinBalance||0),transactions});
 });
 router.post('/gifts/send',auth,guestPermission('gifts'),guestPermission('coins'),async(req:AuthRequest,res)=>{
  const recipientId=String(req.body.recipientId||'');
  const giftId=String(req.body.giftId||'');
  const quantity=Number(req.body.quantity||1);
  const idempotencyKey=String(req.body.idempotencyKey||'');
  if(!validId(recipientId)||recipientId===String(req.userId))return res.status(400).json({error:'Invalid gift recipient'});
  if(!Number.isInteger(quantity)||quantity<1||quantity>20)return res.status(400).json({error:'Quantity must be between 1 and 20'});
  if(!/^[a-f0-9-]{16,80}$/i.test(idempotencyKey))return res.status(400).json({error:'A valid idempotency key is required'});
  const gift:any=await GiftCatalog.findOne({id:giftId,active:true}).lean();
  if(!gift)return res.status(404).json({error:'Gift not found'});
  const blocked=await Block.exists({$or:[{blockerId:req.userId,blockedId:recipientId},{blockerId:recipientId,blockedId:req.userId}]});
  if(blocked)return res.status(403).json({error:'You cannot send gifts when either account has blocked the other'});
  const recipient:any=await User.findOne({_id:recipientId,accountType:{$ne:'guest'},isActive:{$ne:false}}).select('_id');
  if(!recipient)return res.status(404).json({error:'Recipient not found'});
  const totalCoins=gift.coinCost*quantity;
  let event:any;
  try{
   event=await GiftEvent.create({senderId:req.userId,recipientId,giftId,giftName:gift.name,quantity,totalCoins,diamondReward:0,settlementStatus:'pending',senderType:req.accountType==='guest'?'guest':'user',idempotencyKey});
  }catch(error:any){
   if(error?.code!==11000)return res.status(500).json({error:'Could not create gift transaction'});
   event=await GiftEvent.findOne({senderId:req.userId,idempotencyKey}).lean();
   if(!event||event.giftId!==giftId||event.recipientId.toString()!==recipientId||event.quantity!==quantity)return res.status(409).json({error:'Idempotency key was already used'});
   return res.json({ok:true,duplicate:true,gift:event});
  }
  if(req.accountType==='guest'){
   const wallet:any=await GuestWallet.findOneAndUpdate({userId:req.userId,balance:{$gte:totalCoins}},{$inc:{balance:-totalCoins}},{new:true}).lean();
   if(!wallet){await GiftEvent.deleteOne({_id:event._id});return res.status(402).json({error:'Insufficient Guest coins'});}
   await GuestCoinTransaction.create({userId:req.userId,amount:-totalCoins,balanceAfter:wallet.balance,type:'gift_sent',referenceId:String(event._id),description:'Sent '+quantity+' '+gift.name+' gift(s)',idempotencyKey:'gift-'+String(event._id)});
   await GiftEvent.updateOne({_id:event._id},{$set:{settlementStatus:'settled',diamondReward:0}});
  }else{
   const sender:any=await User.findOneAndUpdate({_id:req.userId,accountType:{$ne:'guest'},coinBalance:{$gte:totalCoins}},{$inc:{coinBalance:-totalCoins}},{new:true}).select('coinBalance').lean();
   if(!sender){await GiftEvent.deleteOne({_id:event._id});return res.status(402).json({error:'Insufficient coins'});}
   await CoinTransaction.create({userId:req.userId,amount:-totalCoins,balanceAfter:sender.coinBalance,type:'gift_sent',reason:'Sent '+quantity+' '+gift.name+' gift(s)',source:'gift',actorType:'system',actorId:'system',idempotencyKey:'gift-'+String(event._id),status:'completed'});
   const giftSettings:any=await getGiftSettings();const share=Math.max(0,Math.min(100,Number(giftSettings.recipientDiamondSharePercent)||0));const diamondReward=Math.floor(totalCoins*share/100);
   if(diamondReward>0){const marker='diamondAppliedOps.gift_'+String(event._id);const credited:any=await User.findOneAndUpdate({_id:recipientId,accountType:{$ne:'guest'},[marker]:{$ne:true}},{$inc:{diamondBalance:diamondReward},$set:{[marker]:true}},{new:true}).select('diamondBalance').lean();if(credited)await DiamondTransaction.updateOne({userId:recipientId,idempotencyKey:'gift-'+String(event._id)},{$setOnInsert:{userId:recipientId,amount:diamondReward,balanceAfter:Number(credited.diamondBalance||0),type:'gift_earning',reason:'Gift received: '+quantity+' '+gift.name+' gift(s)',idempotencyKey:'gift-'+String(event._id),actorType:'system',actorId:'system',status:'completed'}},{upsert:true});}
   await GiftEvent.updateOne({_id:event._id},{$set:{settlementStatus:'settled',diamondReward}});
  }
  event=await GiftEvent.findById(event._id).lean();
  try{await Notification.create({userId:recipientId,actorId:req.userId,type:'gift_received',message:'sent you '+quantity+' '+gift.name+' gift'+(quantity===1?'':'s')+'.'});}catch(error){console.error('[GIFT NOTIFICATION ERROR]',error);}
  return res.status(201).json({ok:true,gift:event});
 });
 router.get('/gifts/received',auth,async(req:AuthRequest,res)=>{
  const received=await GiftEvent.find({recipientId:req.userId}).sort({createdAt:-1}).limit(100).lean();
  const senderIds=[...new Set(received.map((gift:any)=>String(gift.senderId)))];
  const senders=await User.find({_id:{$in:senderIds}}).select('profile.displayName profile.avatarUrl').lean();
  const byId=new Map(senders.map((user:any)=>[String(user._id),user]));
  return res.json({gifts:received.map((gift:any)=>{const sender:any=byId.get(String(gift.senderId));return{id:String(gift._id),giftId:gift.giftId,giftName:gift.giftName,quantity:gift.quantity,totalCoins:gift.totalCoins,diamondReward:Number(gift.diamondReward||0),senderName:sender?.profile?.displayName||'Discover user',senderAvatar:sender?.profile?.avatarUrl||'',createdAt:gift.createdAt||null};})});
 });

 router.get('/support/tickets',auth,async(req:AuthRequest,res)=>{const tickets=await SupportTicket.find({userId:req.userId}).sort({lastMessageAt:-1}).limit(50).lean();return res.json({tickets:tickets.map((t:any)=>({id:String(t._id),subject:t.subject,category:t.category,status:t.status,createdAt:t.createdAt||null,lastMessageAt:t.lastMessageAt||t.updatedAt||null}))});});
 router.post('/support/tickets',auth,async(req:AuthRequest,res)=>{const subject=String(req.body.subject||'').trim(),category=String(req.body.category||'general'),message=String(req.body.message||'').trim();if(subject.length<3||subject.length>120)return res.status(400).json({error:'Subject must be 3–120 characters'});if(!['general','account','payment','safety','technical'].includes(category))return res.status(400).json({error:'Choose a valid support category'});if(message.length<1||message.length>2000)return res.status(400).json({error:'Message must be 1–2,000 characters'});const ticket=await SupportTicket.create({userId:req.userId,subject,category,status:'open',lastMessageAt:new Date()});await SupportMessage.create({ticketId:ticket._id,senderType:'user',senderId:String(req.userId),text:message});return res.status(201).json({ok:true,ticket:{id:String(ticket._id),subject,category,status:'open',createdAt:ticket.createdAt,lastMessageAt:ticket.lastMessageAt}});});
 router.get('/support/tickets/:id/messages',auth,async(req:AuthRequest,res)=>{if(!validId(String(req.params.id||'')))return res.status(400).json({error:'Invalid ticket id'});const ticket:any=await SupportTicket.findOne({_id:req.params.id,userId:req.userId}).lean();if(!ticket)return res.status(404).json({error:'Support ticket not found'});const messages=await SupportMessage.find({ticketId:ticket._id}).sort({createdAt:1}).limit(200).lean();await SupportMessage.updateMany({ticketId:ticket._id,senderType:{$in:['admin','staff']},readAt:null},{$set:{readAt:new Date()}});return res.json({ticket:{id:String(ticket._id),subject:ticket.subject,category:ticket.category,status:ticket.status},messages:messages.map((m:any)=>({id:String(m._id),senderType:m.senderType,text:m.text,createdAt:m.createdAt||null}))});});
 router.post('/support/tickets/:id/messages',auth,async(req:AuthRequest,res)=>{const text=String(req.body.text||'').trim();if(!validId(String(req.params.id||'')))return res.status(400).json({error:'Invalid ticket id'});if(!text||text.length>2000)return res.status(400).json({error:'Message must be 1–2,000 characters'});const ticket:any=await SupportTicket.findOne({_id:req.params.id,userId:req.userId});if(!ticket)return res.status(404).json({error:'Support ticket not found'});if(ticket.status==='closed')return res.status(409).json({error:'This ticket is closed'});const message=await SupportMessage.create({ticketId:ticket._id,senderType:'user',senderId:String(req.userId),text});ticket.status='open';ticket.lastMessageAt=new Date();await ticket.save();return res.status(201).json({ok:true,message:{id:String(message._id),senderType:'user',text,createdAt:message.createdAt}});});

 router.get('/agents/me',auth,async(req:AuthRequest,res)=>{const agent:any=await Agent.findOne({userId:req.userId}).lean();if(!agent)return res.json({agent:null});const transactions=await AgentCommissionTransaction.find({agentId:agent._id}).sort({createdAt:-1}).limit(50).lean();return res.json({agent:{status:agent.status,code:agent.code||'',commissionRate:Number(agent.commissionRate||0),referralCount:Number(agent.referralCount||0),commissionBalance:Number(agent.commissionBalance||0),reviewNote:agent.reviewNote||'',createdAt:agent.createdAt||null,transactions:transactions.map((t:any)=>({id:String(t._id),amount:t.amount,balanceAfter:t.balanceAfter,reason:t.reason,source:t.source||'admin_adjustment',status:t.status||'completed',createdAt:t.createdAt||null}))}});});
 router.post('/agents/apply',auth,async(req:AuthRequest,res)=>{if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot apply for the Agent program'});const message=String(req.body.message||'').trim();if(message.length>1000)return res.status(400).json({error:'Application message must be 1,000 characters or less'});const existing:any=await Agent.findOne({userId:req.userId});if(existing&&existing.status!=='rejected')return res.status(409).json({error:'An Agent application already exists'});if(existing&&existing.updatedAt&&Date.now()-new Date(existing.updatedAt).getTime()<30*24*60*60*1000)return res.status(429).json({error:'Please wait 30 days before reapplying'});const agent=await Agent.findOneAndUpdate({userId:req.userId},{$set:{status:'pending',applicationMessage:message,reviewNote:'',approvedAt:null},$unset:{code:1}},{new:true,upsert:true,setDefaultsOnInsert:true});return res.status(201).json({ok:true,agent:{status:agent.status,createdAt:agent.createdAt||null}});});


 router.get('/catalog',auth,guestPermission('discover'),async(req:AuthRequest,res)=>{const q=String(req.query.q||'').trim().slice(0,100),category=String(req.query.category||'all'),page=Math.max(1,Math.min(1000,Number(req.query.page)||1)),limit=Math.max(1,Math.min(50,Number(req.query.limit)||24));if(!['all','app','website','tool'].includes(category))return res.status(400).json({error:'Invalid catalog category'});const filter:any={active:true};if(category!=='all')filter.category=category;if(q){const safeQ=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');filter.$or=[{title:{$regex:safeQ,$options:'i'}},{description:{$regex:safeQ,$options:'i'}},{tags:{$regex:safeQ,$options:'i'}}];}const [rows,total,bookmarks]=await Promise.all([CatalogListing.find(filter).sort({sortOrder:1,createdAt:-1}).skip((page-1)*limit).limit(limit).lean(),CatalogListing.countDocuments(filter),CatalogBookmark.find({userId:req.userId}).select('listingId').lean()]);const ids=rows.map((x:any)=>x._id);const ratings=await CatalogReview.aggregate([{$match:{listingId:{$in:ids}}},{$group:{_id:'$listingId',average:{$avg:'$rating'},count:{$sum:1}}}]);const byId=new Map(ratings.map((x:any)=>[String(x._id),x]));const saved=new Set(bookmarks.map((x:any)=>String(x.listingId)));return res.json({listings:rows.map((x:any)=>catalogCard(x,saved,byId.get(String(x._id)))),page,limit,total});});
 router.get('/catalog/:id/reviews',auth,guestPermission('discover'),async(req:AuthRequest,res)=>{if(!validId(String(req.params.id)))return res.status(400).json({error:'Invalid listing'});const rows=await CatalogReview.find({listingId:req.params.id}).sort({createdAt:-1}).limit(100).lean();const users=await User.find({_id:{$in:rows.map((x:any)=>x.userId)}}).select('profile.displayName').lean();const names=new Map(users.map((u:any)=>[String(u._id),u.profile?.displayName||'Discover user']));return res.json({reviews:rows.map((x:any)=>({id:String(x._id),userId:String(x.userId),displayName:names.get(String(x.userId))||'Discover user',rating:x.rating,comment:x.comment||'',createdAt:x.createdAt||null}))});});
 router.get('/catalog/bookmarks',auth,async(req:AuthRequest,res)=>{if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot bookmark listings'});const rows=await CatalogBookmark.find({userId:req.userId}).sort({createdAt:-1}).limit(200).lean();const listings=await CatalogListing.find({_id:{$in:rows.map((x:any)=>x.listingId)},active:true}).lean();const saved=new Set(rows.map((x:any)=>String(x.listingId)));return res.json({listings:listings.map((x:any)=>catalogCard(x,saved))});});
 router.put('/catalog/:id/bookmark',auth,async(req:AuthRequest,res)=>{if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot bookmark listings'});const id=String(req.params.id||'');if(!validId(id))return res.status(400).json({error:'Invalid listing'});if(!await CatalogListing.exists({_id:id,active:true}))return res.status(404).json({error:'Listing not found'});await CatalogBookmark.updateOne({listingId:id,userId:req.userId},{$setOnInsert:{listingId:id,userId:req.userId}},{upsert:true});return res.json({ok:true,bookmarked:true});});
 router.delete('/catalog/:id/bookmark',auth,async(req:AuthRequest,res)=>{if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot bookmark listings'});const id=String(req.params.id||'');if(!validId(id))return res.status(400).json({error:'Invalid listing'});await CatalogBookmark.deleteOne({listingId:id,userId:req.userId});return res.json({ok:true,bookmarked:false});});
 router.put('/catalog/:id/review',auth,async(req:AuthRequest,res)=>{if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot review listings'});const id=String(req.params.id||''),rating=Number(req.body.rating),comment=String(req.body.comment||'').trim();if(!validId(id)||!Number.isInteger(rating)||rating<1||rating>5||comment.length>1000)return res.status(400).json({error:'Provide a valid listing, a 1–5 rating and a comment up to 1000 characters'});if(!await CatalogListing.exists({_id:id,active:true}))return res.status(404).json({error:'Listing not found'});const review=await CatalogReview.findOneAndUpdate({listingId:id,userId:req.userId},{$set:{rating,comment}},{new:true,upsert:true,setDefaultsOnInsert:true});return res.json({ok:true,review:{id:String(review._id),rating:review.rating,comment:review.comment}});});
 router.delete('/catalog/:id/review',auth,async(req:AuthRequest,res)=>{if(req.accountType==='guest')return res.status(403).json({error:'Guest accounts cannot review listings'});const id=String(req.params.id||'');if(!validId(id))return res.status(400).json({error:'Invalid listing'});await CatalogReview.deleteOne({listingId:id,userId:req.userId});return res.json({ok:true});});
 router.get('/ads',auth,async(req:AuthRequest,res)=>{const placement=String(req.query.placement||'discover');if(!['discover','sidebar','wallet'].includes(placement))return res.status(400).json({error:'Invalid ad placement'});const now=new Date();const ads=await AdCampaign.find({active:true,placement,$and:[{$or:[{startsAt:null},{startsAt:{$lte:now}}]},{$or:[{endsAt:null},{endsAt:{$gt:now}}]}]}).sort({priority:-1}).limit(10).lean();return res.json({ads:ads.map((a:any)=>({id:String(a._id),title:a.title,body:a.body||'',imageUrl:a.imageUrl||'',targetUrl:a.targetUrl}))});});
 router.post('/ads/:id/impression',auth,async(req:AuthRequest,res)=>{const result=await AdCampaign.updateOne({_id:req.params.id,active:true},{$inc:{impressions:1}});return res.json({ok:result.modifiedCount===1});});
 router.post('/ads/:id/click',auth,async(req:AuthRequest,res)=>{const ad:any=await AdCampaign.findOneAndUpdate({_id:req.params.id,active:true},{$inc:{clicks:1}},{new:true}).select('targetUrl').lean();if(!ad)return res.status(404).json({error:'Ad not found'});return res.json({targetUrl:ad.targetUrl});});

 router.post('/live/rooms/:id/token',auth,async(req:AuthRequest,res)=>{
  if(!liveKitConfigured())return res.status(503).json({error:'LiveKit media server is not configured'});
  const platform:any=await getPlatformSettings();
  if(platform.maintenanceMode||platform.liveEnabled!==true)return res.status(503).json({error:'Live streaming is currently disabled'});
  const roomId=String(req.params.id||'');if(!validId(roomId))return res.status(400).json({error:'Invalid live room'});
  const room:any=await LiveRoom.findOne({_id:roomId,status:'live',mediaProvider:'livekit'}).lean();
  if(!room||!room.mediaRoomId)return res.status(404).json({error:'Active LiveKit room not found'});
  const isHost=String(room.hostId)===String(req.userId);
  if(req.accountType==='guest'){const settings:any=await getGuestSettings();const permission=isHost?'liveHosting':'liveViewing';if(!settings?.guestEnabled||settings?.permissions?.[permission]!==true)return res.status(403).json({error:'Guest LiveKit permission is disabled'});}
  if(!isHost){const participant=await LiveParticipant.exists({roomId:room._id,userId:req.userId,status:'joined'});if(!participant)return res.status(403).json({error:'Join the live room before requesting media access'});}
  const blocked=await Block.exists({$or:[{blockerId:req.userId,blockedId:room.hostId},{blockerId:room.hostId,blockedId:req.userId}]});
  if(blocked)return res.status(403).json({error:'Live media access is unavailable because one account has blocked the other'});
  const wsUrl=String(process.env.LIVEKIT_URL);
  return res.json({url:wsUrl,token:liveKitToken(String(req.userId),room.mediaRoomId,isHost),role:isHost?'host':'viewer',expiresIn:600});
 });
 router.get('/live/events',auth,guestPermission('liveViewing'),async(req:AuthRequest,res)=>{
  const platform:any=await getPlatformSettings();
  if(platform.maintenanceMode||platform.liveEnabled!==true)return res.status(503).json({error:'Live streaming is currently disabled'});
  const now=new Date();
  await LiveEvent.updateMany({status:'scheduled',scheduledAt:{$lt:new Date(now.getTime()-2*60*60*1000)}},{$set:{status:'expired'}});
  const events:any[]=await LiveEvent.find({status:{$in:['scheduled','live']},scheduledAt:{$gte:new Date(now.getTime()-2*60*60*1000)}}).sort({scheduledAt:1}).limit(100).lean();
  const hosts:any[]=events.length?await User.find({_id:{$in:events.map(event=>event.hostId)}}).select('profile.displayName profile.avatarUrl').lean():[];
  const hostMap=new Map(hosts.map((host:any)=>[String(host._id),host]));
  return res.json({events:events.map(event=>{const host:any=hostMap.get(String(event.hostId));return{id:String(event._id),hostId:String(event.hostId),hostName:host?.profile?.displayName||'Discover host',hostAvatar:host?.profile?.avatarUrl||'',title:event.title,category:event.category,description:event.description,scheduledAt:event.scheduledAt,status:event.status,roomId:event.roomId?String(event.roomId):null,startedAt:event.startedAt};})});
 });
 router.get('/live/events/mine',auth,guestPermission('liveHosting'),async(req:AuthRequest,res)=>{
  const events=await LiveEvent.find({hostId:req.userId,status:{$in:['scheduled','starting','live','ended','cancelled','expired']}}).sort({scheduledAt:-1}).limit(30).lean();
  return res.json({events:events.map((event:any)=>({id:String(event._id),hostId:String(event.hostId),title:event.title,category:event.category,description:event.description,scheduledAt:event.scheduledAt,status:event.status,roomId:event.roomId?String(event.roomId):null,startedAt:event.startedAt,endedAt:event.endedAt}))});
 });
 router.post('/live/events',auth,guestPermission('liveHosting'),async(req:AuthRequest,res)=>{
  const platform:any=await getPlatformSettings();
  if(platform.maintenanceMode||platform.liveEnabled!==true)return res.status(503).json({error:'Live streaming is currently disabled'});
  const title=String(req.body.title||'').trim(),category=String(req.body.category||'General').trim()||'General',description=String(req.body.description||'').trim();
  const scheduledAt=new Date(String(req.body.scheduledAt||''));
  if(!title||title.length>80||category.length>40||description.length>500||Number.isNaN(scheduledAt.getTime()))return res.status(400).json({error:'Enter a valid title, category, description and schedule time'});
  const now=Date.now();
  if(scheduledAt.getTime()<now+5*60*1000||scheduledAt.getTime()>now+30*24*60*60*1000)return res.status(400).json({error:'Schedule the event at least 5 minutes and no more than 30 days ahead'});
  const upcomingCount=await LiveEvent.countDocuments({hostId:req.userId,status:'scheduled',scheduledAt:{$gte:new Date()}});
  if(upcomingCount>=5)return res.status(429).json({error:'You can have up to 5 upcoming live events'});
  const event=await LiveEvent.create({hostId:req.userId,title,category,description,scheduledAt,status:'scheduled'});
  return res.status(201).json({ok:true,event:{id:String(event._id),title:event.title,category:event.category,description:event.description,scheduledAt:event.scheduledAt,status:event.status}});
 });
 router.post('/live/events/:id/cancel',auth,guestPermission('liveHosting'),async(req:AuthRequest,res)=>{
  const id=String(req.params.id||'');if(!validId(id))return res.status(400).json({error:'Invalid live event'});
  const event=await LiveEvent.findOneAndUpdate({_id:id,hostId:req.userId,status:'scheduled'},{$set:{status:'cancelled'}},{new:true});
  if(!event)return res.status(404).json({error:'Upcoming event not found or already started'});
  return res.json({ok:true,status:event.status});
 });
 router.post('/live/events/:id/start',auth,guestPermission('liveHosting'),async(req:AuthRequest,res)=>{
  const platform:any=await getPlatformSettings();
  if(platform.maintenanceMode||platform.liveEnabled!==true)return res.status(503).json({error:'Live streaming is currently disabled'});
  const id=String(req.params.id||'');if(!validId(id))return res.status(400).json({error:'Invalid live event'});
  const now=Date.now();
  const event:any=await LiveEvent.findOneAndUpdate({_id:id,hostId:req.userId,status:'scheduled',scheduledAt:{$gte:new Date(now-2*60*60*1000),$lte:new Date(now+15*60*1000)}},{$set:{status:'starting'}},{new:true});
  if(!event)return res.status(409).json({error:'Event can start 15 minutes before its scheduled time and up to 2 hours after it'});
  let createdRoom:any=null;
  try{
   if(await LiveRoom.exists({hostId:req.userId,status:'live'})){await LiveEvent.updateOne({_id:event._id,status:'starting'},{$set:{status:'scheduled'}});return res.status(409).json({error:'You already have an active live room'});}
   const host:any=await User.findById(req.userId).select('_id profile.displayName profile.avatarUrl');
   if(!host)throw new Error('Host account not found');
   const room:any=await LiveRoom.create({hostId:req.userId,title:event.title,category:event.category,status:'live',mediaProvider:liveKitConfigured()?'livekit':'not_configured',mediaRoomId:''});createdRoom=room;
   if(liveKitConfigured()){room.mediaRoomId='discover-'+String(room._id);await room.save();}
   event.status='live';event.roomId=room._id;event.startedAt=new Date();await event.save();
   await User.updateOne({_id:req.userId},{$set:{'profile.isLive':true}});
   const followers=await Follow.find({followingId:req.userId}).select('followerId').limit(500).lean();
   if(followers.length){try{await Notification.insertMany(followers.map((follow:any)=>({userId:follow.followerId,actorId:req.userId,type:'live_event_started',message:'started a live event: '+event.title})),{ordered:false});}catch(error){console.error('[LIVE EVENT NOTIFICATION ERROR]',error);}}
   return res.status(201).json({ok:true,eventId:String(event._id),room:{id:String(room._id),hostId:String(req.userId),hostName:host.profile?.displayName||'Host',hostAvatar:host.profile?.avatarUrl||'',title:room.title,category:room.category,viewerCount:0,startedAt:room.startedAt,mediaAvailable:liveKitConfigured(),mediaProvider:liveKitConfigured()?'livekit':'not_configured'},notice:liveKitConfigured()?'Event started. Connect your camera and microphone to begin broadcasting.':'Event started, but LiveKit media is not configured.'});
  }catch(error){if(createdRoom){await LiveRoom.updateOne({_id:createdRoom._id,status:'live'},{$set:{status:'ended',endedAt:new Date(),endedBy:'system:event_start_rollback'}});if(createdRoom.mediaRoomId){try{await terminateLiveKitRoom(createdRoom.mediaRoomId);}catch{}}}await LiveEvent.updateOne({_id:event._id,status:{$in:['starting','live']}},{$set:{status:'scheduled',roomId:null,startedAt:null}});console.error('[LIVE EVENT START ERROR]',error);return res.status(500).json({error:error instanceof Error?error.message:'Could not start live event'});}
 });
 router.get('/live/rooms',auth,guestPermission('liveViewing'),async(req:AuthRequest,res)=>{
  await LiveParticipant.updateMany({status:'joined',lastSeenAt:{$lt:new Date(Date.now()-90000)}},{$set:{status:'left',leftAt:new Date()}});
  const platform:any=await getPlatformSettings();
  if(platform.maintenanceMode||platform.liveEnabled!==true)return res.status(503).json({error:'Live streaming is currently disabled'});
  const rooms:any[]=await LiveRoom.find({status:'live'}).sort({startedAt:-1}).limit(100).lean();
  const ids=rooms.map(room=>room._id);
  const counts=ids.length?await LiveParticipant.aggregate([{$match:{roomId:{$in:ids},status:'joined'}},{$group:{_id:'$roomId',count:{$sum:1}}}]):[];
  const countMap=new Map(counts.map((row:any)=>[String(row._id),Number(row.count)]));
  const hosts:any[]=rooms.length?await User.find({_id:{$in:rooms.map(room=>room.hostId)}}).select('profile.displayName profile.avatarUrl profile.gender profile.country profile.isLive').lean():[];
  const hostMap=new Map(hosts.map((host:any)=>[String(host._id),host]));
  return res.json({rooms:rooms.map(room=>{const host:any=hostMap.get(String(room.hostId));return{id:String(room._id),hostId:String(room.hostId),hostName:host?.profile?.displayName||'Discover host',hostAvatar:host?.profile?.avatarUrl||'',title:room.title,category:room.category,viewerCount:countMap.get(String(room._id))||0,startedAt:room.startedAt,mediaAvailable:room.mediaProvider==='livekit'&&liveKitConfigured(),mediaProvider:room.mediaProvider};})});
 });
 router.post('/live/rooms',auth,guestPermission('liveHosting'),async(req:AuthRequest,res)=>{
  const platform:any=await getPlatformSettings();
  if(platform.maintenanceMode||platform.liveEnabled!==true)return res.status(503).json({error:'Live streaming is currently disabled'});
  const title=String(req.body.title||'').trim(),category=String(req.body.category||'General').trim()||'General';
  if(!title||title.length>80||category.length>40)return res.status(400).json({error:'A title up to 80 characters and category up to 40 characters are required'});
  const existing=await LiveRoom.exists({hostId:req.userId,status:'live'});
  if(existing)return res.status(409).json({error:'You already have an active live room'});
  const host:any=await User.findById(req.userId).select('_id profile.displayName profile.avatarUrl');
  if(!host)return res.status(404).json({error:'Host account not found'});
  const room=await LiveRoom.create({hostId:req.userId,title,category,status:'live',mediaProvider:liveKitConfigured()?'livekit':'not_configured',mediaRoomId:''});
  if(liveKitConfigured()){room.mediaRoomId='discover-'+String(room._id);await room.save();}
  await User.updateOne({_id:req.userId},{$set:{'profile.isLive':true}});
  const followers=await Follow.find({followingId:req.userId}).select('followerId').limit(500).lean();
  if(followers.length){try{await Notification.insertMany(followers.map((follow:any)=>({userId:follow.followerId,actorId:req.userId,type:'live_started',message:'started a live room: '+title})),{ordered:false});}catch(error){console.error('[LIVE NOTIFICATION ERROR]',error);}}
  return res.status(201).json({room:{id:String(room._id),hostId:String(req.userId),hostName:host.profile?.displayName||'Host',title:room.title,category:room.category,viewerCount:0,startedAt:room.startedAt,mediaAvailable:liveKitConfigured(),mediaProvider:liveKitConfigured()?'livekit':'not_configured'},notice:liveKitConfigured()?'LiveKit room created. Connect your camera and microphone to start broadcasting.':'Room created. LiveKit server credentials are not configured, so media broadcast is unavailable.'});
 });
 router.post('/live/rooms/:id/join',auth,guestPermission('liveViewing'),async(req:AuthRequest,res)=>{
  const roomId=String(req.params.id||'');
  if(!validId(roomId))return res.status(400).json({error:'Invalid live room'});
  const platform:any=await getPlatformSettings();
  if(platform.maintenanceMode||platform.liveEnabled!==true)return res.status(503).json({error:'Live streaming is currently disabled'});
  const room:any=await LiveRoom.findOne({_id:roomId,status:'live'}).lean();
  if(!room)return res.status(404).json({error:'Live room not found'});
  if(String(room.hostId)===String(req.userId))return res.status(400).json({error:'Host cannot join their own room as a viewer'});
  const blocked=await Block.exists({$or:[{blockerId:req.userId,blockedId:room.hostId},{blockerId:room.hostId,blockedId:req.userId}]});
  if(blocked)return res.status(403).json({error:'You cannot join this room because one account has blocked the other'});
  await LiveParticipant.findOneAndUpdate({roomId:room._id,userId:req.userId},{$set:{status:'joined',joinedAt:new Date(),lastSeenAt:new Date(),leftAt:null}},{upsert:true,new:true,setDefaultsOnInsert:true});
  const viewerCount=await LiveParticipant.countDocuments({roomId:room._id,status:'joined'});
  return res.json({ok:true,room:{id:String(room._id),hostId:String(room.hostId),title:room.title,category:room.category,viewerCount,mediaAvailable:room.mediaProvider==='livekit'&&liveKitConfigured(),mediaProvider:room.mediaProvider},notice:room.mediaProvider==='livekit'&&liveKitConfigured()?'Joined. Connecting to live media…':'Viewer presence is active; media playback is unavailable until a streaming provider is configured.'});
 });
 router.post('/live/rooms/:id/heartbeat',auth,guestPermission('liveViewing'),async(req:AuthRequest,res)=>{
  const roomId=String(req.params.id||'');if(!validId(roomId))return res.status(400).json({error:'Invalid live room'});
  const room=await LiveRoom.exists({_id:roomId,status:'live'});if(!room)return res.status(404).json({error:'Live room not found'});
  const result=await LiveParticipant.updateOne({roomId,userId:req.userId,status:'joined'},{$set:{lastSeenAt:new Date()}});
  if(!result.matchedCount)return res.status(409).json({error:'Join the room before sending heartbeat'});
  return res.json({ok:true});
 });
 router.post('/live/rooms/:id/leave',auth,guestPermission('liveViewing'),async(req:AuthRequest,res)=>{
  const roomId=String(req.params.id||'');if(!validId(roomId))return res.status(400).json({error:'Invalid live room'});
  await LiveParticipant.updateOne({roomId,userId:req.userId,status:'joined'},{$set:{status:'left',leftAt:new Date()}});
  return res.json({ok:true});
 });
 router.post('/live/rooms/:id/end',auth,guestPermission('liveHosting'),async(req:AuthRequest,res)=>{
  const roomId=String(req.params.id||'');if(!validId(roomId))return res.status(400).json({error:'Invalid live room'});
  const activeRoom:any=await LiveRoom.findOne({_id:roomId,hostId:req.userId,status:'live'}).select('mediaProvider mediaRoomId');
  if(!activeRoom)return res.status(404).json({error:'Active room not found or you are not the host'});
  if(activeRoom.mediaProvider==='livekit'&&activeRoom.mediaRoomId){try{await terminateLiveKitRoom(activeRoom.mediaRoomId);}catch(error){console.error('[LIVEKIT ROOM TERMINATION]',error);return res.status(502).json({error:'Could not terminate the LiveKit media room. Retry after checking the media server.'});}}
  const room:any=await LiveRoom.findOneAndUpdate({_id:roomId,hostId:req.userId,status:'live'},{$set:{status:'ended',endedAt:new Date(),endedBy:String(req.userId)}},{new:true});
  if(!room)return res.status(409).json({error:'Live room changed before it could be ended'});
  await Promise.all([User.updateOne({_id:req.userId},{$set:{'profile.isLive':false}}),LiveParticipant.updateMany({roomId:room._id,status:'joined'},{$set:{status:'left',leftAt:new Date()}}),LiveEvent.updateMany({roomId:room._id,status:'live'},{$set:{status:'ended',endedAt:new Date()}})]);
  return res.json({ok:true,roomId:String(room._id)});
 });
 router.post('/live/rooms/:id/report',auth,guestPermission('liveViewing'),async(req:AuthRequest,res)=>{
  const roomId=String(req.params.id||''),reason=String(req.body.reason||'').trim();
  if(!validId(roomId)||reason.length<5||reason.length>500)return res.status(400).json({error:'Choose a valid room and provide a 5–500 character report reason'});
  const room:any=await LiveRoom.findOne({_id:roomId,status:'live'}).select('_id hostId');
  if(!room)return res.status(404).json({error:'Live room not found'});
  if(String(room.hostId)===String(req.userId))return res.status(400).json({error:'You cannot report your own room'});
  const duplicate=await LiveReport.exists({roomId:room._id,reporterId:req.userId,status:'pending'});
  if(duplicate)return res.status(409).json({error:'You already reported this room'});
  const report=await LiveReport.create({roomId:room._id,reporterId:req.userId,hostId:room.hostId,reason});
  return res.status(201).json({ok:true,reportId:String(report._id)});
 });
 return router;
}
