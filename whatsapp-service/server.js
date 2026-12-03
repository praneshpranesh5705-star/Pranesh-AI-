import http from "node:http";
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import pino from "pino";
import makeWASocket, { Browsers, DisconnectReason, useMultiFileAuthState } from "@whiskeysockets/baileys";
import QRCode from "qrcode";

const log = pino({ level: process.env.LOG_LEVEL || "info" });
const port = Number(process.env.PORT || 3001);
const host = process.env.HOST || "0.0.0.0";
const token = process.env.WHATSAPP_SERVICE_TOKEN || "";
const authDir = resolve(process.env.WHATSAPP_AUTH_DIR || "./data/whatsapp-auth");
const settingsFile = resolve("./data/settings.json");
let socket = null, connected = false, connecting = false, qr = null, phone = null, name = null, lastError = null, autoReply = false, reconnectTimer = null, stopping = false;
const seen = new Set();

async function loadSettings(){try{const s=JSON.parse(await readFile(settingsFile,"utf8"));autoReply=Boolean(s.autoReply);}catch{}}
async function saveSettings(){await mkdir(dirname(settingsFile),{recursive:true});await writeFile(settingsFile,JSON.stringify({autoReply},null,2),"utf8");}
function status(){return {connected,connecting,qr,phone,name,error:lastError,autoReply};}
function sendJson(res,statusCode,data){res.writeHead(statusCode,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify(data));}
async function readBody(req){let raw="";for await(const chunk of req){raw+=chunk;if(raw.length>100_000)throw new Error("Request too large");}return raw?JSON.parse(raw):{};}

async function aiReply(text){
  if(!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not configured on the WhatsApp service.");
  const model=encodeURIComponent(process.env.GEMINI_MODEL||"gemini-2.5-flash");
  const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":process.env.GEMINI_API_KEY},body:JSON.stringify({systemInstruction:{parts:[{text:"You are Pranesh AI, a polite personal WhatsApp assistant. Reply briefly and naturally in the same language as the sender. Never ask for passwords, OTPs, payment details or sensitive information. If the message asks to stop, do not reply. Do not pretend to be the account owner."}]},contents:[{role:"user",parts:[{text}]}],generationConfig:{maxOutputTokens:350,temperature:0.5}}),signal:AbortSignal.timeout(20000)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data?.error?.message||"Gemini request failed");
  return (data.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("").trim();
}

async function onMessage({messages,type}){
  if(type!=="notify"||!Array.isArray(messages))return;
  for(const msg of messages){
    const jid=msg?.key?.remoteJid||"";
    if(!jid||msg.key.fromMe||jid==="status@broadcast"||jid.endsWith("@g.us")||jid.includes("@broadcast")||jid.endsWith("@newsletter"))continue;
    const id=msg.key.id||"";
    if(!id||seen.has(id))continue;
    seen.add(id);if(seen.size>2000)seen.clear();
    const body=msg.message;
    const text=String(body?.conversation||body?.extendedTextMessage?.text||"").trim();
    if(!text||!autoReply)continue;
    // Safe default: only contacts explicitly listed in WHATSAPP_ALLOWED_NUMBERS can trigger AI replies.
    const allowed=(process.env.WHATSAPP_ALLOWED_NUMBERS||"").split(/[\s,;]+/).map(x=>x.replace(/\D/g,"")).filter(Boolean);
    const sender=jid.split("@")[0].split(":")[0].replace(/\D/g,"");
    if(!allowed.includes(sender)){log.info({sender},"Ignored inbound message: sender is not allowlisted");continue;}
    if(/\b(stop|unsubscribe|don't message|do not message|வெண்டாம்|நிறுத்து)\b/i.test(text)){log.info({sender},"Opt-out phrase detected; no reply sent");continue;}
    try{const reply=await aiReply(text);if(reply)await socket.sendMessage(jid,{text:reply});}
    catch(error){log.error({err:error,sender},"AI reply failed");}
  }
}

async function connect(){
  if(connected||connecting)return status();
  stopping=false;connecting=true;lastError=null;
  try{
    await mkdir(authDir,{recursive:true});
    const {state,saveCreds}=await useMultiFileAuthState(authDir);
    socket=makeWASocket({auth:state,browser:Browsers.ubuntu("Chrome"),logger:pino({level:"silent"}),syncFullHistory:false,markOnlineOnConnect:false});
    socket.ev.on("creds.update",saveCreds);
    socket.ev.on("messages.upsert",onMessage);
    socket.ev.on("connection.update",({connection,qr:rawQr,lastDisconnect})=>{
      if(rawQr)QRCode.toDataURL(rawQr,{width:280,margin:1}).then(v=>qr=v).catch(()=>qr=null);
      if(connection==="open"){connected=true;connecting=false;qr=null;lastError=null;phone=socket?.user?.id?.split(":")[0]?.split("@")[0]||null;name=socket?.user?.name||null;log.info("WhatsApp connected");}
      if(connection==="close"){
        connected=false;connecting=false;
        const code=lastDisconnect?.error?.output?.statusCode;
        if(code===DisconnectReason.loggedOut){qr=null;phone=null;name=null;lastError="WhatsApp logged out. Start connection and scan a new QR code.";await rm(authDir,{recursive:true,force:true}).catch(()=>{});log.warn("WhatsApp logged out; old session credentials cleared");}
        else if(!stopping){lastError="WhatsApp disconnected; reconnecting…";clearTimeout(reconnectTimer);reconnectTimer=setTimeout(()=>connect().catch(()=>{}),3000);}
      }
    });
  }catch(error){connecting=false;lastError=error.message;log.error({err:error},"Could not start WhatsApp connection");}
  return status();
}

async function disconnect(){
  stopping=true;clearTimeout(reconnectTimer);
  try{await socket?.logout();}catch{}
  try{socket?.end?.(new Error("Disconnected by dashboard"));}catch{}
  socket=null;connected=false;connecting=false;qr=null;phone=null;name=null;return status();
}

const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url||"/","http://localhost");
  if(req.method==="GET"&&url.pathname==="/health"){return sendJson(res,200,{ok:true,service:"pranesh-ai-whatsapp"});}
  if(!token||req.headers.authorization!=="Bearer "+token)return sendJson(res,401,{error:"Unauthorized"});
  try{
    if(req.method==="GET"&&url.pathname==="/status")return sendJson(res,200,status());
    if(req.method==="POST"&&url.pathname==="/connect")return sendJson(res,200,{status:await connect()});
    if(req.method==="POST"&&url.pathname==="/disconnect")return sendJson(res,200,{status:await disconnect()});
    if(req.method==="POST"&&url.pathname==="/settings"){const body=await readBody(req);autoReply=Boolean(body.autoReply);await saveSettings();return sendJson(res,200,{status:status()});}
    if(req.method==="POST"&&url.pathname==="/send"){
      const body=await readBody(req),digits=String(body.phone||"").replace(/\D/g,""),text=String(body.text||"").trim();
      if(!connected||!socket)return sendJson(res,409,{error:"WhatsApp is not connected."});
      if(!/^[1-9]\d{7,14}$/.test(digits))return sendJson(res,400,{error:"Enter a valid international phone number including country code."});
      if(!text||text.length>4000)return sendJson(res,400,{error:"Message must contain 1–4000 characters."});
      const result=await socket.sendMessage(digits+"@s.whatsapp.net",{text});
      return sendJson(res,200,{sent:true,id:result?.key?.id||null});
    }
    return sendJson(res,404,{error:"Not found"});
  }catch(error){log.error({err:error},"Request failed");return sendJson(res,500,{error:error.message||"Internal service error"});}
});

await loadSettings();
server.listen(port,host,()=>log.info({host,port},"Pranesh AI WhatsApp service listening"));
access(resolve(authDir,"creds.json")).then(()=>connect()).catch(()=>{});
process.on("SIGTERM",async()=>{await disconnect();server.close(()=>process.exit(0));});
process.on("SIGINT",async()=>{await disconnect();server.close(()=>process.exit(0));});
