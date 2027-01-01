import {Router,Request,Response,NextFunction} from 'express';
import mongoose,{Schema} from 'mongoose';
import {unlink} from 'node:fs/promises';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';

const router=Router();
let onUserDeleted:((userId:string)=>void)|null=null;
export function setAdminUserDeletionHook(hook:(userId:string)=>void){onUserDeleted=hook;}
const AdminSession=mongoose.models.DiscoverAdminSession||mongoose.model('DiscoverAdminSession',new Schema({
  tokenHash:{type:String,required:true,unique:true},
  expiresAt:{type:Date,required:true,expires:0}
},{timestamps:true}));
function userModel(){return mongoose.models.User||mongoose.model('User',new Schema({}, {strict:false,collection:'users'}));}
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
function safeEqual(a:string,b:string){const x=Buffer.from(hash(a),'hex');const y=Buffer.from(hash(b),'hex');return timingSafeEqual(x,y);}
type AdminRequest=Request&{adminAuthenticated?:boolean};
async function requireAdmin(req:AdminRequest,res:Response,next:NextFunction){
  try{
    const header=req.headers.authorization||'';
    const token=header.startsWith('Bearer ')?header.slice(7):'';
    if(!token)return res.status(401).json({error:'Admin sign in required'});
    const session=await AdminSession.findOne({tokenHash:hash(token),expiresAt:{$gt:new Date()}});
    if(!session)return res.status(401).json({error:'Admin session expired'});
    req.adminAuthenticated=true;next();
  }catch{return res.status(500).json({error:'Admin authentication failed'});}
}
router.post('/login',async(req,res)=>{
  const expectedEmail=process.env.DISCOVER_ADMIN_EMAIL||'';
  const expectedPassword=process.env.DISCOVER_ADMIN_PASSWORD||'';
  const email=String(req.body.email||'').trim().toLowerCase();
  const password=String(req.body.password||'');
  if(!expectedEmail||!expectedPassword)return res.status(503).json({error:'Admin credentials are not configured on the server'});
  if(!safeEqual(email,expectedEmail.trim().toLowerCase())||!safeEqual(password,expectedPassword))return res.status(401).json({error:'Invalid admin credentials'});
  const token=randomBytes(32).toString('hex');
  await AdminSession.create({tokenHash:hash(token),expiresAt:new Date(Date.now()+12*60*60*1000)});
  res.json({token,expiresIn:43200});
});
router.post('/logout',requireAdmin,async(req,res)=>{
  const token=(req.headers.authorization||'').slice(7);
  await AdminSession.deleteOne({tokenHash:hash(token)});
  res.json({ok:true});
});
router.get('/overview',requireAdmin,async(_req,res)=>{
  const [totalUsers,activeUsers,bannedUsers]=await Promise.all([
    userModel().countDocuments({}),userModel().countDocuments({isActive:{$ne:false}}),userModel().countDocuments({isActive:false})
  ]);
  res.json({totalUsers,activeUsers,bannedUsers,modules:{advertisements:'planned',coins:'combined_wallet',agents:'planned',reports:'planned',liveModeration:'planned'}});
});
router.get('/users',requireAdmin,async(req,res)=>{
  const q=String(req.query.q||'').trim().slice(0,100);
  const page=Math.max(1,Math.min(10000,Number(req.query.page)||1));
  const filter:any={};
  if(q){const safe=q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');filter.$or=[{email:{$regex:safe,$options:'i'}},{phone:{$regex:safe,$options:'i'}},{'profile.displayName':{$regex:safe,$options:'i'}}];}
  const [users,total]=await Promise.all([
    userModel().find(filter).select('email phone profile isActive createdAt coinBalance').sort({createdAt:-1}).skip((page-1)*25).limit(25).lean(),
    userModel().countDocuments(filter)
  ]);
  res.json({users:users.map((u:any)=>({id:String(u._id),email:u.email||'',phone:u.phone||'',displayName:u.profile?.displayName||'',avatarUrl:u.profile?.avatarUrl||'',isActive:u.isActive!==false,coinBalance:Number(u.coinBalance||0),createdAt:u.createdAt||null})),total,page,pages:Math.max(1,Math.ceil(total/25))});
});
async function applyCoinAdjustment(ledger:any){
  const User=userModel();
  const Ledger=mongoose.model('DiscoverCoinTransaction');
  const userId=String(ledger.userId);
  const operationKey=String(ledger._id);
  const markerPath=`coinAppliedOps.${operationKey}`;
  const current:any=await User.findById(userId).select('coinBalance '+markerPath).lean();
  if(!current){
    await Ledger.updateOne({_id:ledger._id,status:'pending'},{$set:{status:'rejected'}});
    return {status:'missing' as const};
  }
  const recorded=current.coinAppliedOps?.[operationKey];
  if(recorded!==undefined&&recorded!==null){
    await Ledger.updateOne({_id:ledger._id,status:'pending'},{$set:{balanceAfter:Number(recorded),status:'completed'}});
    return {status:'completed' as const,balance:Number(recorded)};
  }
  const condition:any={_id:userId,[markerPath]:{$exists:false}};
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
  ],{new:true}).select('coinBalance coinAppliedOps').lean();
  if(updated){
    const balance=Number(updated.coinAppliedOps?.[operationKey]??updated.coinBalance??0);
    await Ledger.updateOne({_id:ledger._id,status:'pending'},{$set:{balanceAfter:balance,status:'completed'}});
    return {status:'completed' as const,balance};
  }
  const after:any=await User.findById(userId).select('coinBalance '+markerPath).lean();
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
router.post('/users/:id/coins',requireAdmin,async(req,res)=>{
  const userId=String(req.params.id);
  if(!mongoose.Types.ObjectId.isValid(userId))return res.status(400).json({error:'Invalid user id'});
  const amount=Number(req.body.amount),reason=String(req.body.reason||'').trim(),idempotencyKey=String(req.body.idempotencyKey||'');
  if(!Number.isSafeInteger(amount)||amount===0||Math.abs(amount)>1000000)return res.status(400).json({error:'Amount must be a non-zero whole number between -1,000,000 and 1,000,000'});
  if(!reason||reason.length>500)return res.status(400).json({error:'A reason of 1–500 characters is required'});
  if(!/^[a-f0-9-]{16,80}$/i.test(idempotencyKey))return res.status(400).json({error:'Invalid idempotency key'});
  const token=(req.headers.authorization||'').slice(7);
  const session=await AdminSession.findOne({tokenHash:hash(token)}).select('_id');
  if(!session)return res.status(401).json({error:'Admin session expired'});
  const Ledger=mongoose.model('DiscoverCoinTransaction');
  let ledger:any;
  try{
    ledger=await Ledger.create({userId,amount,type:'admin_adjustment',reason,source:'admin_panel',actorType:'admin',actorId:String(session._id),idempotencyKey,status:'pending'});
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
router.post('/users/:id/ban',requireAdmin,async(req,res)=>{
  if(!mongoose.Types.ObjectId.isValid(String(req.params.id)))return res.status(400).json({error:'Invalid user id'});
  const minutes=req.body.durationMinutes===null?null:Number(req.body.durationMinutes);
  if(minutes!==null&&(!Number.isFinite(minutes)||minutes<1||minutes>525600))return res.status(400).json({error:'Ban duration must be between 1 minute and 365 days, or null for permanent'});
  const reason=String(req.body.reason||'Admin moderation').trim().slice(0,500);
  const banUntil=minutes===null?null:new Date(Date.now()+minutes*60000);
  const result=await userModel().updateOne({_id:String(req.params.id)},{$set:{isActive:false,banUntil,banReason:reason}});
  if(!result.matchedCount)return res.status(404).json({error:'User not found'});
  res.json({ok:true,banUntil,permanent:minutes===null});
});
router.delete('/users/:id',requireAdmin,async(req,res)=>{
  const userId=String(req.params.id);
  if(!mongoose.Types.ObjectId.isValid(userId))return res.status(400).json({error:'Invalid user id'});
  try{
    const User=userModel();
    const user:any=await User.findById(userId).select('profile.avatarUrl').lean();
    if(!user)return res.status(404).json({error:'User not found'});
    // Disable the account first so it cannot be used while cleanup runs.
    await User.updateOne({_id:userId},{$set:{isActive:false}});
    await mongoose.model('Session').deleteMany({userId});
    await mongoose.model('DiscoverCoinTransaction').deleteMany({userId});
    await User.deleteOne({_id:userId});
    onUserDeleted?.(userId);
    const avatar=String(user.profile?.avatarUrl||'');
    const match=avatar.match(/^\/api\/uploads\/([a-f0-9]{32}\.(?:jpg|png|webp))$/i);
    if(match){
      const uploadDir=process.env.DISCOVER_UPLOAD_DIR||'/srv/acis-data/discover/uploads';
      await unlink(uploadDir+'/'+match[1]).catch(()=>undefined);
    }
    return res.json({ok:true,deleted:true});
  }catch{
    return res.status(500).json({error:'Could not completely delete user. Check server logs and account state.'});
  }
});
router.post('/users/:id/unban',requireAdmin,async(req,res)=>{
  if(!mongoose.Types.ObjectId.isValid(String(req.params.id)))return res.status(400).json({error:'Invalid user id'});
  const result=await userModel().updateOne({_id:String(req.params.id)},{$set:{isActive:true,banUntil:null,banReason:''}});
  if(!result.matchedCount)return res.status(404).json({error:'User not found'});
  res.json({ok:true});
});
export default router;
