export const uploadLimits:Record<string,number>={'image/jpeg':5242880,'image/png':5242880,'image/webp':5242880,'application/pdf':10485760};
export function validSignature(mime:string,b:Uint8Array){
 if(mime==='image/jpeg')return b[0]===255&&b[1]===216&&b[2]===255;
 if(mime==='image/png')return [137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
 const s=new TextDecoder().decode(b.slice(0,12));
 if(mime==='image/webp')return s.startsWith('RIFF')&&s.slice(8,12)==='WEBP';
 return mime==='application/pdf'&&s.startsWith('%PDF-');
}
