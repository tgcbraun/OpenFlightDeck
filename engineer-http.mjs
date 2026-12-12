export async function controlRequest(req,res,port,apply) {
  const hosts = new Set(['127.0.0.1:'+port,'localhost:'+port]);
  if (!hosts.has(req.headers.host) || req.headers.origin!=='http://'+req.headers.host) {
    res.writeHead(403).end('Use the local panel to operate switches'); return;
  }
  if(req.headers['content-type']?.split(';')[0]!=='application/json') {
    res.writeHead(415).end('JSON required'); return;
  }
  try {
    let chunks=[],size=0;
    for await(const chunk of req) {
      size+=chunk.length;
      if(size>1024){res.writeHead(413).end();return;}
      chunks.push(chunk);
    }
    const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(!input || typeof input!=='object' || Object.keys(input).sort().join()!=='expected,id,session,value') {
      res.writeHead(400).end('Invalid switch request');return;
    }
    await apply(input);
    res.writeHead(204,{'Cache-Control':'no-store'}).end();
  } catch(e) {res.writeHead(e instanceof SyntaxError ? 400 : 409,{'Content-Type':'text/plain'}).end(e.message);}
}
