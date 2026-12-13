"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Battery, Cable, CheckCircle2, CircleAlert, Cpu, Gauge, Play, RotateCcw, RotateCw, RotateCw as TurnIcon, Settings2, ShieldCheck, SlidersHorizontal, Square, Trash2, Zap } from "lucide-react";
import "./engineering-lab.css";

type Part = { id: string; name: string; type: string; pins: string[]; note: string };
type Wire = { id: string; from: string; to: string };
const palette: Part[] = [
  { id:"esp32", name:"ESP32 Dev Board", type:"Controller", pins:["3V3","GND","GPIO 18","GPIO 19","GPIO 21","GPIO 22","GPIO 34"], note:"Reads sensors and sends control signals." },
  { id:"uno", name:"Arduino Uno", type:"Controller", pins:["5V","GND","D3","D5","D6","A0"], note:"Alternative microcontroller for beginner projects." },
  { id:"driver", name:"L298N Motor Driver", type:"Motor control", pins:["12V","GND","ENA","IN1","IN2","OUT1","OUT2"], note:"Switches battery power to DC motors." },
  { id:"motor", name:"DC Gear Motor", type:"Actuator", pins:["M+","M-"], note:"Provides wheel drive; never connect directly to a GPIO." },
  { id:"servo", name:"Servo Motor", type:"Actuator", pins:["VCC","GND","SIGNAL"], note:"Can turn a steering linkage or move an attachment." },
  { id:"ultrasonic", name:"Ultrasonic Sensor", type:"Sensor", pins:["VCC","GND","TRIG","ECHO"], note:"Measures approximate distance to an obstacle." },
  { id:"soil", name:"Soil Moisture Sensor", type:"Sensor", pins:["VCC","GND","AO"], note:"Provides a moisture-related analog reading." },
  { id:"dht", name:"DHT22 Sensor", type:"Sensor", pins:["VCC","GND","DATA"], note:"Measures ambient temperature and humidity." },
  { id:"battery", name:"Battery Pack", type:"Power", pins:["+","-"], note:"Powers the motor driver and regulated electronics." },
  { id:"breadboard", name:"Breadboard", type:"Prototyping", pins:["+ rail","- rail","A-J"], note:"Temporary, solderless circuit prototyping." }
];
const makeId = () => Math.random().toString(36).slice(2,9);
const requirements = ["ESP32 or Arduino controller","L298N motor driver","Battery pack","DC gear motor"];

export default function EngineeringLabPage() {
  const [parts,setParts] = useState<Part[]>([]);
  const [wires,setWires] = useState<Wire[]>([]);
  const [from,setFrom] = useState("");
  const [to,setTo] = useState("");
  const [running,setRunning] = useState(false);
  const [direction,setDirection] = useState("STOP");
  const [steering,setSteering] = useState("CENTER");
  const [obstacle,setObstacle] = useState(false);
  const [distance,setDistance] = useState(85);
  const [moisture,setMoisture] = useState(42);
  const [temperature,setTemperature] = useState(29);
  const [battery,setBattery] = useState(12.2);
  const [speed,setSpeed] = useState(0);
  const [notice,setNotice] = useState("Add the required components to begin a rover simulation.");

  const ready = useMemo(() => ["esp32","uno"].some(id=>parts.some(p=>p.id===id)) && ["driver","battery","motor"].every(id=>parts.some(p=>p.id===id)),[parts]);
  const pinOptions = useMemo(()=>parts.flatMap(p=>p.pins.map(pin=>({value:p.name+" / "+pin,label:p.name+" · "+pin}))),[parts]);

  useEffect(()=>{
    if(!running) { setSpeed(0); return; }
    const timer=window.setInterval(()=>{
      setBattery(v=>Math.max(10.5,Number((v-0.001).toFixed(2))));
      setSpeed(v=>obstacle?0:Math.min(1,Number((v+0.12).toFixed(2))));
      if(obstacle){setDirection("STOP");setNotice("Obstacle detected — motors stopped by the safety rule.");}
    },500);
    return ()=>window.clearInterval(timer);
  },[running,obstacle]);

  function addPart(item:Part){
    if(parts.some(p=>p.id===item.id)){setNotice(item.name+" is already in your workspace.");return;}
    setParts(old=>[...old,item]);setNotice(item.name+" added. Review its pins and connect it.");setRunning(false);
  }
  function connect(){
    if(!from||!to||from===to){setNotice("Choose two different component pins.");return;}
    if(wires.some(w=>(w.from===from&&w.to===to)||(w.from===to&&w.to===from))){setNotice("That connection already exists.");return;}
    setWires(old=>[...old,{id:makeId(),from,to}]);setNotice("Connection added. Check voltage and pin compatibility before building real hardware.");
  }
  function start(){
    if(!ready){setNotice("Missing parts: add a controller, L298N driver, battery and DC gear motor.");return;}
    if(obstacle){setNotice("Clear the virtual obstacle before starting.");return;}
    setRunning(true);setDirection("FORWARD");setNotice("Simulation running. Virtual rover is moving forward.");
  }
  function stop(){setRunning(false);setDirection("STOP");setSteering("CENTER");setNotice("Emergency stop: virtual drive motors stopped.");}
  function steer(value:string){if(!running){setNotice("Start the simulation before steering.");return;}setSteering(value);setNotice("Steering set to "+value.toLowerCase()+".");}
  return <main className="eng-shell">
    <header className="eng-top"><Link href="/" className="eng-back"><ArrowLeft size={16}/> Back to Pranesh AI</Link><div className="eng-brand"><span>✦</span> PRANESH <b>AI</b> <i>/ ENGINEERING LAB</i></div><span className="eng-beta">SIMULATOR BETA</span></header>
    <section className="eng-hero"><div className="eng-eyebrow"><span/> VIRTUAL PROTOTYPING ENVIRONMENT</div><h1>Build it.<br/><em>Test it virtually.</em></h1><p>Assemble a virtual electronics kit, connect component pins and test a simulated agricultural rover before you wire real hardware.</p><div className="eng-hero-tags"><span><Cpu size={14}/> COMPONENT WORKSPACE</span><span><Cable size={14}/> PIN CONNECTIONS</span><span><Gauge size={14}/> LIVE SIMULATION</span></div></section>
    <div className="eng-grid">
      <aside className="eng-panel eng-palette"><div className="eng-panel-head"><div><small>01 / COMPONENT LIBRARY</small><h2>Parts palette</h2></div><span>{palette.length} PARTS</span></div><p className="eng-muted">Tap a component to add it to your assembly.</p><div className="eng-part-list">{palette.map(p=><button key={p.id} className="eng-part" onClick={()=>addPart(p)} disabled={parts.some(x=>x.id===p.id)}><span className="eng-part-icon">{p.type==="Controller"?"◈":p.type==="Sensor"?"⌁":p.type==="Power"?"ϟ":p.type==="Actuator"?"⚙":"▦"}</span><span><b>{p.name}</b><small>{p.type}</small></span><strong>{parts.some(x=>x.id===p.id)?"ADDED":"+"}</strong></button>)}</div></aside>
      <section className="eng-panel eng-workspace"><div className="eng-panel-head"><div><small>02 / VIRTUAL ASSEMBLY</small><h2>My circuit bench</h2></div><button className="eng-text-button" onClick={()=>{setParts([]);setWires([]);stop();setNotice("Workspace cleared. Add components to start again.");}}> <RotateCcw size={13}/> Reset</button></div>
        <div className="eng-bench"><div className="eng-bench-grid"/>{parts.length===0?<div className="eng-empty"><div>＋</div><b>Your bench is empty</b><span>Add ESP32, sensors, motors and power components from the library.</span></div>:<div className="eng-added-grid">{parts.map(p=><article className="eng-added" key={p.id}><div className="eng-added-top"><span>{p.type}</span><button onClick={()=>{setParts(old=>old.filter(x=>x.id!==p.id));setWires(old=>old.filter(w=>!w.from.startsWith(p.name+" / ")&&!w.to.startsWith(p.name+" / ")));setRunning(false);}} aria-label={"Remove "+p.name}><Trash2 size={13}/></button></div><b>{p.name}</b><small>{p.pins.join(" · ")}</small><p>{p.note}</p></article>)}</div>}</div>
        <div className="eng-connect"><div className="eng-connect-title"><Cable size={15}/> Pin-to-pin connections</div><div className="eng-connect-row"><select value={from} onChange={e=>setFrom(e.target.value)}><option value="">From component pin…</option>{pinOptions.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select><span>→</span><select value={to} onChange={e=>setTo(e.target.value)}><option value="">To component pin…</option>{pinOptions.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select><button onClick={connect} disabled={pinOptions.length<2}>Connect</button></div>{wires.length===0?<p className="eng-muted">No wires yet. Select two pins to create a virtual connection.</p>:<div className="eng-wire-list">{wires.map(w=><div key={w.id}><span>{w.from}</span><b>↔</b><span>{w.to}</span><button onClick={()=>setWires(old=>old.filter(x=>x.id!==w.id))} aria-label="Remove wire">×</button></div>)}</div>}<div className="eng-safety"><ShieldCheck size={15}/> Visual wiring only: this first simulator does not electrically solve circuits or certify pin compatibility. Verify voltage, current, grounding and datasheets before real assembly.</div></div>
      </section>
      <section className="eng-panel eng-simulator"><div className="eng-panel-head"><div><small>03 / LIVE VIRTUAL TEST</small><h2>Smart tractor simulator</h2></div><span className={running?"eng-live":"eng-idle"}>{running?"● RUNNING":"● STANDBY"}</span></div>
        <div className="eng-scene"><div className="eng-scene-grid"/><div className={"eng-rover "+(running&&!obstacle?"moving":"")+(steering==="LEFT"?" turn-left":steering==="RIGHT"?" turn-right":"")}><div className="eng-rover-top"/><div className="eng-rover-board">ESP32</div><div className="eng-rover-sensor">◉</div><div className="eng-rover-wheel w1"/><div className="eng-rover-wheel w2"/><div className="eng-rover-wheel w3"/><div className="eng-rover-wheel w4"/></div>{obstacle&&<div className="eng-obstacle">▰ OBSTACLE</div>}<div className="eng-scene-caption">VIRTUAL FOUR-WHEEL AGRI ROVER</div></div>
        <div className="eng-drive"><div className="eng-drive-row"><button onClick={start} disabled={running||!ready||obstacle}><Play size={14}/> Start</button><button className="eng-stop" onClick={stop}><Square size={13}/> Emergency stop</button></div><div className="eng-direction"><button onClick={()=>{if(running&&!obstacle){setDirection("FORWARD");setNotice("Moving forward.");}else setNotice("Start the rover first.");}}>↑ Forward</button><div><button onClick={()=>steer("LEFT")}>← Left</button><button onClick={stop}>■ Stop</button><button onClick={()=>steer("RIGHT")}>Right →</button></div><button onClick={()=>{if(running&&!obstacle){setDirection("REVERSE");setNotice("Moving in reverse.");}else setNotice("Start the rover first.");}}>↓ Reverse</button></div><div className="eng-drive-state"><span>DRIVE <b>{direction}</b></span><span>STEERING <b>{steering}</b></span><span>SPEED <b>{Math.round(speed*100)}%</b></span></div></div>
        <div className="eng-sensor-grid"><div className="eng-reading"><span>ULTRASONIC DISTANCE</span><b>{obstacle?12:distance} <small>cm</small></b><input type="range" min="5" max="200" value={distance} onChange={e=>setDistance(Number(e.target.value))}/></div><div className="eng-reading"><span>SOIL MOISTURE</span><b>{moisture}<small>%</small></b><input type="range" min="0" max="100" value={moisture} onChange={e=>setMoisture(Number(e.target.value))}/></div><div className="eng-reading"><span>TEMPERATURE</span><b>{temperature}<small>°C</small></b><input type="range" min="10" max="45" value={temperature} onChange={e=>setTemperature(Number(e.target.value))}/></div><div className="eng-reading"><span>BATTERY</span><b><Battery size={15}/> {battery.toFixed(1)}<small>V</small></b><div className="eng-battery-track"><i style={{width:Math.max(0,Math.min(100,(battery/12.6)*100))+"%"}}/></div></div></div>
        <label className="eng-obstacle-toggle"><input type="checkbox" checked={obstacle} onChange={e=>{setObstacle(e.target.checked);if(e.target.checked){setRunning(false);setDirection("STOP");setSpeed(0);setNotice("Obstacle inserted. Safety stop activated.");}else setNotice("Obstacle cleared. You can restart the rover.");}}/><span><b>Insert obstacle in front of rover</b><small>Tests the virtual emergency-stop response.</small></span><span className="eng-toggle">{obstacle?"ON":"OFF"}</span></label>
        <div className="eng-notice"><CircleAlert size={15}/>{notice}</div>
      </section>
    </div>
    <section className="eng-checklist"><div><small>04 / PRE-FLIGHT CHECK</small><h2>Before starting the virtual rover</h2><p>The simulation checks that the basic drive components are present. It does not replace electrical design review.</p></div><div className="eng-requirements">{requirements.map((r,i)=>{const ok=i===0?parts.some(p=>["esp32","uno"].includes(p.id)):parts.some(p=>p.id===["","driver","battery","motor"][i]);return <span className={ok?"ok":""} key={r}>{ok?<CheckCircle2 size={15}/>:<CircleAlert size={15}/>} {r}</span>})}</div><div className="eng-check-result">{ready?"Required virtual drive components detected.":"Add the missing drive components to enable Start."}</div></section>
    <footer className="eng-footer">PRANESH AI · ENGINEERING LAB <span>EDUCATIONAL SIMULATION — NOT A HARDWARE VALIDATION TOOL</span></footer>
  </main>;
}
