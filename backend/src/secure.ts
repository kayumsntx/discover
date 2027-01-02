import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';

function encryptionKey(){
 const value=String(process.env.DISCOVER_PAYOUT_ENCRYPTION_KEY||'').trim();
 if(!/^[a-f0-9]{64}$/i.test(value))return null;
 return Buffer.from(value,'hex');
}

export function payoutEncryptionConfigured(){return encryptionKey()!==null;}

export function encryptPayoutAccount(value:string){
 const key=encryptionKey();
 if(!key)throw new Error('DISCOVER_PAYOUT_ENCRYPTION_KEY must be configured before withdrawals can be accepted');
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 const ciphertext=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
 return 'v1:'+iv.toString('hex')+':'+cipher.getAuthTag().toString('hex')+':'+ciphertext.toString('hex');
}

export function decryptPayoutAccount(value:string){
 const key=encryptionKey();
 if(!key)throw new Error('Payout encryption key is not configured');
 const [version,ivHex,tagHex,dataHex]=String(value||'').split(':');
 if(version!=='v1'||!ivHex||!tagHex||!dataHex)throw new Error('Invalid encrypted payout details');
 const decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(ivHex,'hex'));
 decipher.setAuthTag(Buffer.from(tagHex,'hex'));
 return Buffer.concat([decipher.update(Buffer.from(dataHex,'hex')),decipher.final()]).toString('utf8');
}
