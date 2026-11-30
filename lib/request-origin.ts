// Local aliases are equivalent only on the same protocol and port. Never trust
// forwarded host headers or widen a configured production origin.
export function collectionOriginAllowed(req:Request,publicOrigin=process.env.PUBLIC_ORIGIN):boolean {
 const raw=req.headers.get('origin');if(!raw)return true;
 try{
  const origin=new URL(raw);if(origin.origin!==raw)return false;
  if(publicOrigin)return origin.origin===new URL(publicOrigin).origin;
  const target=new URL(req.url);if(origin.origin===target.origin)return true;
  const local=(host:string)=>host==='localhost'||host==='127.0.0.1'||host==='[::1]';
  return local(origin.hostname)&&local(target.hostname)&&origin.protocol===target.protocol&&origin.port===target.port;
 }catch{return false;}
}
