import {createHmac} from 'node:crypto';
export function liveKitConfigured(){
 const url=String(process.env.LIVEKIT_URL||'').trim(),key=String(process.env.LIVEKIT_API_KEY||'').trim(),secret=String(process.env.LIVEKIT_API_SECRET||'').trim();
 let validUrl=false;try{const parsed=new URL(url);validUrl=parsed.protocol==='wss:'||parsed.protocol==='ws:';}catch{}
 return validUrl&&key.length>=8&&secret.length>=32&&!key.toLowerCase().startsWith('replace-')&&!secret.toLowerCase().startsWith('replace-');
}
export function liveKitToken(identity:string,room:string,canPublish:boolean,ttlSeconds=600){
 const now=Math.floor(Date.now()/1000);
 const header=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
 const payload=Buffer.from(JSON.stringify({iss:process.env.LIVEKIT_API_KEY,sub:identity,nbf:now-5,iat:now,exp:now+ttlSeconds,video:{roomJoin:true,room,canPublish,canSubscribe:true,canPublishData:canPublish}})).toString('base64url');
 const body=header+'.'+payload;
 const signature=createHmac('sha256',String(process.env.LIVEKIT_API_SECRET)).update(body).digest('base64url');
 return body+'.'+signature;
}
export async function terminateLiveKitRoom(room:string){
 if(!liveKitConfigured())return;
 const now=Math.floor(Date.now()/1000),apiKey=String(process.env.LIVEKIT_API_KEY),secret=String(process.env.LIVEKIT_API_SECRET);
 const header=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
 const payload=Buffer.from(JSON.stringify({iss:apiKey,sub:'discover-admin',nbf:now-5,iat:now,exp:now+60,video:{roomAdmin:true,room}})).toString('base64url');
 const body=header+'.'+payload,token=body+'.'+createHmac('sha256',secret).update(body).digest('base64url');
 const base=String(process.env.LIVEKIT_URL).replace(/^ws/i,'http').replace(/\/+$/,'');
 const response=await fetch(base+'/twirp/livekit.RoomService/DeleteRoom',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({room})});
 if(!response.ok&&response.status!==404)throw new Error('LiveKit room termination failed: '+response.status);
}

export async function removeLiveKitParticipant(room:string,identity:string){
 if(!liveKitConfigured())throw new Error('LiveKit is not configured');
 const now=Math.floor(Date.now()/1000),apiKey=String(process.env.LIVEKIT_API_KEY),secret=String(process.env.LIVEKIT_API_SECRET);
 const header=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
 const payload=Buffer.from(JSON.stringify({iss:apiKey,sub:'discover-admin',nbf:now-5,iat:now,exp:now+60,video:{roomAdmin:true,room}})).toString('base64url');
 const body=header+'.'+payload,token=body+'.'+createHmac('sha256',secret).update(body).digest('base64url');
 const base=String(process.env.LIVEKIT_URL).replace(/^ws/i,'http').replace(/\/+$/,'');
 const response=await fetch(base+'/twirp/livekit.RoomService/RemoveParticipant',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({room,identity})});
 if(!response.ok&&response.status!==404)throw new Error('LiveKit participant removal failed: '+response.status);
}
