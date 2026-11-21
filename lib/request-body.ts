export async function readJsonBody(req:Request,maxBytes=4096){
 if(Number(req.headers.get('content-length'))>maxBytes)throw new RangeError('Request body too large');
 const reader=req.body?.getReader();if(!reader)throw new SyntaxError('JSON body required');let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>maxBytes)throw new RangeError('Request body too large');chunks.push(value);}}
 catch(error){await reader.cancel();throw error;}finally{reader.releaseLock();}
 const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw new SyntaxError('JSON object required');return value;
}
