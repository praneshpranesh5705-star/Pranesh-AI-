"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2, LogOut, MessageCircle, RefreshCw, Send, ShieldCheck, Smartphone, Wifi, WifiOff } from "lucide-react";

type Status = { connected?: boolean; connecting?: boolean; qr?: string | null; phone?: string | null; name?: string | null; error?: string | null; autoReply?: boolean };
const TOKEN_KEY = "pranesh-ai-wa-dashboard-token";

export default function WhatsAppPage() {
  const [token,setToken] = useState("");
  const [tokenInput,setTokenInput] = useState("");
  const [status,setStatus] = useState<Status>({});
  const [loading,setLoading] = useState(false);
  const [message,setMessage] = useState("");
  const [phone,setPhone] = useState("");
  const [notice,setNotice] = useState("");
  const [autoReply,setAutoReply] = useState(false);

  const request = useCallback(async (action:string, method:"GET"|"POST"="GET", payload?:Record<string,unknown>) => {
    const res = await fetch("/api/whatsapp/"+action,{method,headers:{"Content-Type":"application/json","x-dashboard-token":token},...(payload?{body:JSON.stringify(payload)}:{})});
    const data = await res.json().catch(()=>({}));
    if(!res.ok) throw new Error(data.error || "WhatsApp service request failed.");
    return data;
  },[token]);

  const refresh = useCallback(async () => {
    if(!token) return;
    try { const data=await request("status"); setStatus(data); setAutoReply(Boolean(data.autoReply)); }
    catch(e){setNotice(e instanceof Error?e.message:"Could not reach WhatsApp service.");}
  },[request,token]);

  useEffect(()=>{const saved=sessionStorage.getItem(TOKEN_KEY);if(saved){setToken(saved);setTokenInput(saved);}},[]);
  useEffect(()=>{if(token) refresh();},[token,refresh]);
  useEffect(()=>{if(!token||!status.connecting||status.connected)return;const timer=window.setInterval(()=>refresh(),2000);return()=>window.clearInterval(timer);},[token,status.connecting,status.connected,refresh]);

  async function run(action:string,payload?:Record<string,unknown>){
    setLoading(true);setNotice("");
    try {const data=await request(action,"POST",payload);if(data.status)setStatus(data.status);else await refresh();if(action==="connect")setNotice("Connection started. Scan the QR code with WhatsApp → Linked devices.");else if(action==="disconnect")setNotice("WhatsApp session disconnected.");else if(action==="send"){setMessage("");setNotice("Message sent.");}else if(action==="settings")setNotice("Automation settings saved.");}
    catch(e){setNotice(e instanceof Error?e.message:"Request failed.");}
    finally{setLoading(false);}
  }

  function saveToken(){const value=tokenInput.trim();if(!value)return;sessionStorage.setItem(TOKEN_KEY,value);setToken(value);setNotice("Dashboard access token saved for this browser tab.");}
  function forgetToken(){sessionStorage.removeItem(TOKEN_KEY);setToken("");setTokenInput("");setStatus({});}

  return <main className="wa-page">
    <header className="wa-header"><Link href="/" className="wa-back"><ArrowLeft size={17}/> Back to Pranesh AI</Link><div className="wa-brand"><span><MessageCircle size={18}/></span> WhatsApp Connect</div><button className="wa-refresh" onClick={refresh} disabled={!token||loading}><RefreshCw size={15}/> Refresh</button></header>
    <section className="wa-content">
      <div className="wa-heading"><div className="wa-kicker">PERSONAL WHATSAPP · BAILEYS</div><h1>Connect your <span>WhatsApp</span></h1><p>Link your personal WhatsApp account with a QR code. Keep this service running to maintain the connection.</p></div>
      {!token ? <section className="wa-card wa-token"><ShieldCheck size={24}/><h2>Secure dashboard access</h2><p>Enter the dashboard access token configured on your Pranesh AI deployment. It is kept only in this browser tab.</p><input type="password" value={tokenInput} onChange={e=>setTokenInput(e.target.value)} placeholder="Dashboard access token"/><button className="wa-primary" onClick={saveToken} disabled={!tokenInput.trim()}>Unlock WhatsApp controls</button></section> :
      <>
        <div className="wa-grid">
          <section className="wa-card wa-connection"><div className="wa-card-head"><div><div className="wa-card-label">CONNECTION STATUS</div><h2>{status.connected?"WhatsApp connected":status.connecting?"Waiting for QR scan":"Not connected"}</h2></div><span className={"wa-status "+(status.connected?"online":status.connecting?"pending":"offline")}>{status.connected?<Wifi size={14}/>:<WifiOff size={14}/>} {status.connected?"Online":status.connecting?"Pending":"Offline"}</span></div>
            {status.connected?<div className="wa-connected"><div className="wa-success"><CheckCircle2 size={27}/></div><strong>{status.name||"WhatsApp account"}</strong><span>{status.phone||"Linked device active"}</span><p>Your WhatsApp session is active on the service.</p><button className="wa-danger" onClick={()=>run("disconnect")} disabled={loading}><LogOut size={15}/> Disconnect device</button></div>:
            <div className="wa-qr-area">{status.qr?<><div className="wa-qr"><img src={status.qr} alt="WhatsApp linking QR code"/></div><strong>Scan with your phone</strong><ol><li>Open WhatsApp on your phone.</li><li>Go to <b>Linked devices</b>.</li><li>Tap <b>Link a device</b> and scan this QR.</li></ol><p className="wa-small">QR codes expire. Refresh or reconnect to get a new one.</p></>:<><div className="wa-phone"><Smartphone size={35}/></div><strong>Ready to link your device?</strong><p>Start the WhatsApp service, then request a QR code.</p><button className="wa-primary" onClick={()=>run("connect")} disabled={loading}>{loading?<Loader2 className="spin" size={16}/>:<Wifi size={16}/>} Start connection</button></>}</div>}
            {status.error&&<p className="wa-error">{status.error}</p>}
          </section>
          <section className="wa-card wa-settings"><div className="wa-card-label">AUTOMATION</div><h2>AI auto-reply</h2><p>Keep automatic replies disabled until you configure and test your allowlist and Gemini key on the WhatsApp service.</p><div className="wa-toggle-row"><div><strong>Enable auto-reply</strong><small>Only approved contacts should receive replies.</small></div><button className={"wa-toggle "+(autoReply?"active":"")} onClick={()=>setAutoReply(v=>!v)} aria-label="Toggle auto reply"><span/></button></div><button className="wa-secondary" onClick={()=>run("settings",{autoReply})} disabled={loading}>Save automation setting</button><div className="wa-safety"><ShieldCheck size={16}/> Auto-reply is off by default. Configure contact permissions on the service before enabling it.</div></section>
        </div>
        <section className="wa-card wa-send"><div className="wa-card-label">MANUAL MESSAGE</div><h2>Send a WhatsApp message</h2><p>Send a one-to-one text message from your linked account.</p><div className="wa-send-fields"><input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="International number, e.g. 919876543210"/><textarea value={message} onChange={e=>setMessage(e.target.value)} placeholder="Write your message..."/><button className="wa-primary" onClick={()=>run("send",{phone,text:message})} disabled={loading||!status.connected||!phone.trim()||!message.trim()}><Send size={15}/> Send message</button></div></section>
        <button className="wa-forget" onClick={forgetToken}>Lock dashboard controls</button>
      </>}
      {notice&&<div className="wa-notice">{notice}</div>}
      <div className="wa-warning"><ShieldCheck size={18}/><div><strong>Important: personal WhatsApp connection</strong><p>Baileys is an unofficial WhatsApp Web integration, not a Meta-approved API. Use responsibly, message only people who expect to hear from you, and understand that WhatsApp may log out the linked session or restrict accounts. Do not use bulk messaging.</p></div></div>
    </section>
  </main>;
}
