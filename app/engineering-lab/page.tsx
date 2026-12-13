"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Battery, Cable, CheckCircle2, CircleAlert, Cpu, Gauge, Play, RotateCcw, ShieldCheck, Square, Trash2, Zap, Activity, Move, CircuitBoard, Wrench, ChevronDown } from "lucide-react";
import "./engineering-lab.css";

type Pin = { id:string; label:string; kind:"power"|"ground"|"input"|"output"|"bidirectional"; voltage?:number };
type Part = { id:string; name:string; type:string; icon:string; note:string; pins:Pin[] };
type Wire = { id:string; from:string; to:string };
const pin = (label:string,kind:Pin["kind"],voltage?:number):Pin=>({id:label,label,kind,voltage});
const palette:Part[] = [
 {id:"esp32",name:"ESP32 Dev Board",type:"Controller",icon:"◈",note:"3.3V logic controller with Wi-Fi and Bluetooth.",pins:[pin("3V3","power",3.3),pin("VIN","power",5),pin("GND","ground"),pin("GPIO 18","bidirectional",3.3),pin("GPIO 19","bidirectional",3.3),pin("GPIO 21","bidirectional",3.3),pin("GPIO 22","bidirectional",3.3),pin("GPIO 34","input",3.3)]},
 {id:"uno",name:"Arduino Uno",type:"Controller",icon:"◈",note:"5V logic microcontroller board.",pins:[pin("5V","power",5),pin("GND","ground"),pin("D3","bidirectional",5),pin("D5","bidirectional",5),pin("D6","bidirectional",5),pin("A0","input",5)]},
 {id:"driver",name:"L298N Motor Driver",type:"Motor driver",icon:"▥",note:"Dual H-bridge motor driver module.",pins:[pin("12V","power",12),pin("5V","power",5),pin("GND","ground"),pin("ENA","input",5),pin("IN1","input",5),pin("IN2","input",5),pin("OUT1","output"),pin("OUT2","output")]},
 {id:"motor",name:"DC Gear Motor",type:"Actuator",icon:"⚙",note:"Wheel drive motor; connect through a motor driver.",pins:[pin("M+","input"),pin("M-","input")]},
 {id:"servo",name:"Steering Servo",type:"Actuator",icon:"⚙",note:"Signal, regulated supply and common ground required.",pins:[pin("VCC","power",5),pin("GND","ground"),pin("SIGNAL","input",5)]},
 {id:"ultrasonic",name:"HC-SR04 Ultrasonic",type:"Sensor",icon:"⌁",note:"Echo output is commonly 5V; use a divider/level shifter for ESP32.",pins:[pin("VCC","power",5),pin("GND","ground"),pin("TRIG","input",5),pin("ECHO","output",5)]},
 {id:"soil",name:"Soil Moisture Sensor",type:"Sensor",icon:"⌁",note:"Check sensor output voltage before connecting to ESP32 ADC.",pins:[pin("VCC","power",3.3),pin("GND","ground"),pin("AO","output",3.3)]},
 {id:"dht",name:"DHT22 Sensor",type:"Sensor",icon:"⌁",note:"Digital temperature and humidity sensor.",pins:[pin("VCC","power",3.3),pin("GND","ground"),pin("DATA","bidirectional",3.3)]},
 {id:"battery",name:"Battery Pack",type:"Power",icon:"▤",note:"Choose a pack matched to motor and regulator ratings.",pins:[pin("+","power",12),pin("-","ground")]},
 {id:"breadboard",name:"Breadboard",type:"Prototyping",icon:"▦",note:"Solderless prototyping board; rails are shared in real hardware.",pins:[pin("+ rail","power",5),pin("- rail","ground"),pin("A-J","bidirectional")]}
];
const requirements=["ESP32 or Arduino controller","L298N motor driver","Battery pack","DC gear motor"];
const makeId=()=>Math.random().toString(36).slice(2,10);
function parsePin(value:string,parts:Part[]){const [partName,pinName]=value.split(" / ");const part=parts.find(p=>p.name===partName);return {part,pin:part?.pins.find(p=>p.label===pinName)};}
function validateWire(w:Wire,parts:Part[]){
 const a=parsePin(w.from,parts),b=parsePin(w.to,parts);
 if(!a.part||!b.part||!a.pin||!b.pin)return "A connected component or pin is missing.";
 if(a.part.id===b.part.id)return "A component cannot be wired to itself.";
 if(a.pin.kind==="ground"&&b.pin.kind==="ground")return "";
 if(a.pin.kind==="ground"||b.pin.kind==="ground")return "";
 if(a.pin.kind==="power"&&b.pin.kind==="power"&&a.pin.voltage&&b.pin.voltage&&a.pin.voltage!==b.pin.voltage)return "Voltage mismatch: "+a.pin.voltage+"V and "+b.pin.voltage+"V rails should not be tied together.";
 if(a.pin.kind==="output"&&b.pin.kind==="output")return "Output-to-output connection may cause contention.";
 if(a.pin.kind==="power"&&b.pin.kind!=="power")return "Power pin connected directly to a signal pin. Check the circuit design.";
 if(b.pin.kind==="power"&&a.pin.kind!=="power")return "Signal pin connected directly to a power pin. Check the circuit design.";
 const esp=(a.part.id==="esp32"&&a.pin.voltage===5&&a.pin.kind==="output")||(b.part.id==="esp32"&&b.pin.voltage===5&&b.pin.kind==="output");
 if(esp)return "Potential 5V signal on ESP32: its GPIO pins are not 5V tolerant. Use a level shifter.";
 return "";
}
export default function EngineeringLabPage(){
 const [parts,setParts]=useState<Part[]>([]);
 const [wires,setWires]=useState<Wire[]>([]);
 const [from,setFrom]=useState("");const [to,setTo]=useState("");
 const [running,setRunning]=useState(false);const [direction,setDirection]=useState("STOP");const [steering,setSteering]=useState("CENTER");
 const [obstacle,setObstacle]=useState(false);const [distance,setDistance]=useState(85);const [moisture,setMoisture]=useState(42);const [temperature,setTemperature]=useState(29);const [battery,setBattery]=useState(12.2);const [speed,setSpeed]=useState(0);
 const [notice,setNotice]=useState("Drag a part from the library onto the bench, or tap Add.");
 const starterSketch = `// Pranesh AI · ESP32 motor test
// Educational subset: pinMode, digitalWrite, analogWrite
const int MOTOR_IN1 = 18;
const int MOTOR_IN2 = 19;
const int MOTOR_PWM = 21;

void setup() {
  pinMode(MOTOR_IN1, OUTPUT);
  pinMode(MOTOR_IN2, OUTPUT);
  pinMode(MOTOR_PWM, OUTPUT);
  digitalWrite(MOTOR_IN1, HIGH);
  digitalWrite(MOTOR_IN2, LOW);
  analogWrite(MOTOR_PWM, 180);
}

void loop() {
  // Change HIGH/LOW and PWM to test motor behaviour
}`;
 const [sketch,setSketch]=useState(starterSketch);
 const [sketchStatus,setSketchStatus]=useState("Ready to run the supported Arduino-style commands.");
 const [gpio,setGpio]=useState<Record<number,number>>({18:1,19:0,21:180,22:0});
 const [sketchLogs,setSketchLogs]=useState<string[]>([]);
 const [motorEnabled,setMotorEnabled]=useState(true);
 const [dragId,setDragId]=useState("");const [activeTab,setActiveTab]=useState("all");
 const ready=useMemo(()=>["esp32","uno"].some(id=>parts.some(p=>p.id===id))&&["driver","battery","motor"].every(id=>parts.some(p=>p.id===id)),[parts]);
 const pinOptions=useMemo(()=>parts.flatMap(p=>p.pins.map(q=>({value:p.name+" / "+q.label,label:p.name+" · "+q.label}))),[parts]);
 const issues=useMemo(()=>wires.map(w=>({wire:w,message:validateWire(w,parts)})).filter(x=>x.message),[wires,parts]);
 const categories=["all","Controller","Motor driver","Sensor","Actuator","Power","Prototyping"];
 const filtered=activeTab==="all"?palette:palette.filter(p=>p.type===activeTab);
 useEffect(()=>{if(!running){setSpeed(0);return;}const timer=window.setInterval(()=>{setBattery(v=>Math.max(10.5,Number((v-.001).toFixed(2))));setSpeed(v=>obstacle?0:Math.min(1,Number((v+.1).toFixed(2))));},500);return()=>window.clearInterval(timer);},[running,obstacle]);
 function addPart(item:Part){if(parts.some(p=>p.id===item.id)){setNotice(item.name+" is already on the bench.");return;}setParts(old=>[...old,item]);setNotice(item.name+" placed on the circuit bench.");}
 function placeDragged(){const item=palette.find(p=>p.id===dragId);if(item)addPart(item);setDragId("");}
 function removePart(item:Part){setParts(old=>old.filter(p=>p.id!==item.id));setWires(old=>old.filter(w=>!w.from.startsWith(item.name+" / ")&&!w.to.startsWith(item.name+" / ")));setRunning(false);setNotice(item.name+" removed. Its wires were also removed.");}
 function connect(){if(!from||!to||from===to){setNotice("Select two different component pins.");return;}const w={id:makeId(),from,to};const issue=validateWire(w,parts);if(issue){setNotice("Connection warning: "+issue);return;}if(wires.some(x=>(x.from===from&&x.to===to)||(x.from===to&&x.to===from))){setNotice("That connection already exists.");return;}setWires(old=>[...old,w]);setNotice("Connection added. Run Circuit Check to review the full wiring.");}
 function runSketch(){
  const next:Record<number,number>={...gpio};
  const errors:string[]=[];
  const statements=sketch.split(/\\r?\\n/).map(line=>line.replace(/\\/\\*.*?\\*\\//g,"").replace(/\\/\\/.*$/,"").trim()).filter(Boolean);
  const commands=statements.filter(line=>/^(digitalWrite|analogWrite)\\s*\\(/.test(line));
  for(const line of commands){
   const m=line.match(/^(digitalWrite|analogWrite)\\s*\\(\\s*(\\d+)\\s*,\\s*(HIGH|LOW|\\d+)\\s*\\)\\s*;?$/);
   if(!m){errors.push("Unsupported command: "+line);continue;}
   const pinNumber=Number(m[2]);
   if(![18,19,21,22].includes(pinNumber)){errors.push("GPIO "+pinNumber+" is not exposed in this starter simulator.");continue;}
   const value=m[1]==="digitalWrite"?(m[3]==="HIGH"?1:m[3]==="LOW"?0:NaN):Number(m[3]);
   if(!Number.isFinite(value)||value<0||value>(m[1]==="analogWrite"?255:1)){errors.push("Invalid output value on GPIO "+pinNumber);continue;}
   next[pinNumber]=value;
  }
  if(!commands.length)errors.push("No supported digitalWrite() or analogWrite() commands found.");
  setGpio(next);setMotorEnabled(true);
  const log=Object.entries(next).map(([p,v])=>"GPIO "+p+" → "+v).concat(errors);
  setSketchLogs(log);setSketchStatus(errors.length?errors.join(" "):"Sketch subset executed. GPIO output states updated.");
 }
 function setGpioPin(pinNumber:number,value:number){setGpio(old=>({...old,[pinNumber]:value}));setSketchStatus("GPIO "+pinNumber+" manually set to "+value+".");}
 const motorMode=gpio[18]===1&&gpio[19]===0?"FORWARD":gpio[18]===0&&gpio[19]===1?"REVERSE":gpio[18]===0&&gpio[19]===0?"COAST / STOP":"BRAKE";
 const motorPwm=Math.max(0,Math.min(255,gpio[21]||0));
 function start(){if(!ready){setNotice("Add a controller, L298N driver, battery and DC motor first.");return;}if(obstacle){setNotice("Clear the obstacle before starting.");return;}if(issues.length){setNotice("Fix the wiring warnings before starting the simulated rover.");return;}setRunning(true);setDirection("FORWARD");setNotice("Virtual rover simulation running. No physical hardware is controlled.");}
 function stop(){setRunning(false);setDirection("STOP");setSteering("CENTER");setNotice("Emergency stop: virtual drive motors stopped.");}
 function steer(v:string){if(!running){setNotice("Start the simulation before steering.");return;}setSteering(v);setNotice("Steering set to "+v.toLowerCase()+".");}
 function reset(){stop();setParts([]);setWires([]);setFrom("");setTo("");setObstacle(false);setBattery(12.2);setNotice("Bench reset. Add parts to begin a new build.");}
 const diagramWires=wires.map((w,i)=>{const a=parsePin(w.from,parts),b=parsePin(w.to,parts);const ai=parts.findIndex(p=>p.id===a.part?.id),bi=parts.findIndex(p=>p.id===b.part?.id);const x1=75+(ai%3)*190,y1=75+Math.floor(ai/3)*125;const x2=75+(bi%3)*190,y2=75+Math.floor(bi/3)*125;return <path key={w.id} d={`M ${x1} ${y1} C ${(x1+x2)/2} ${y1-35-i*2}, ${(x1+x2)/2} ${y2+35+i*2}, ${x2} ${y2}`} fill="none" stroke={i%3===0?"#76e5df":i%3===1?"#a99aff":"#e6bd72"} strokeWidth="2.5" strokeLinecap="round"/>;});
 return <main className="eng-shell">
  <header className="eng-top"><Link href="/" className="eng-back"><ArrowLeft size={16}/> Back to Pranesh AI</Link><div className="eng-brand"><span>✦</span> PRANESH <b>AI</b> <i>/ ENGINEERING LAB</i></div><span className="eng-beta">SIMULATOR PRO</span></header>
  <section className="eng-hero"><div className="eng-eyebrow"><span/> VIRTUAL PROTOTYPING ENVIRONMENT</div><h1>Build it.<br/><em>Test it virtually.</em></h1><p>A hands-on electronics workbench for agricultural robotics. Drag components, connect pins, inspect wiring warnings and test a virtual rover.</p><div className="eng-hero-tags"><span><Cpu size={14}/> COMPONENT LIBRARY</span><span><Cable size={14}/> VISUAL CIRCUITS</span><span><Activity size={14}/> LIVE SIMULATION</span></div></section>
  <div className="eng-grid">
   <aside className="eng-panel eng-palette"><div className="eng-panel-head"><div><small>01 / COMPONENT LIBRARY</small><h2>Parts palette</h2></div><span>{palette.length} PARTS</span></div><p className="eng-muted">Drag a component to the bench or tap Add.</p><div className="eng-category-tabs">{categories.map(c=><button key={c} className={activeTab===c?"active":""} onClick={()=>setActiveTab(c)}>{c==="all"?"All":c}</button>)}</div><div className="eng-part-list">{filtered.map(p=><article key={p.id} className="eng-part-card" draggable onDragStart={()=>setDragId(p.id)} onDragEnd={()=>setDragId("")}><span className="eng-part-icon">{p.icon}</span><span className="eng-part-copy"><b>{p.name}</b><small>{p.type} · {p.pins.length} pins</small></span><button className="eng-add-part" onClick={()=>addPart(p)} disabled={parts.some(x=>x.id===p.id)}>{parts.some(x=>x.id===p.id)?"Added":"+ Add"}</button></article>)}</div><div className="eng-drag-hint"><Move size={13}/> Drag parts onto the virtual bench</div></aside>
   <section className="eng-panel eng-workspace"><div className="eng-panel-head"><div><small>02 / VIRTUAL ASSEMBLY</small><h2>My circuit bench</h2></div><button className="eng-text-button" onClick={reset}><RotateCcw size={13}/> Reset</button></div>
    <div className={"eng-bench "+(dragId?"drag-active":"")} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();placeDragged();}}><div className="eng-bench-grid"/>{parts.length===0?<div className="eng-empty"><div>＋</div><b>Drop components here</b><span>Drag ESP32, sensors, motors and power components from the library.</span></div>:<><svg className="eng-wire-svg" viewBox="0 0 600 400" preserveAspectRatio="none">{diagramWires}</svg><div className="eng-added-grid">{parts.map(p=><article className="eng-added" key={p.id} draggable onDragStart={()=>setDragId(p.id)}><div className="eng-added-top"><span>{p.type}</span><button onClick={()=>removePart(p)} aria-label={"Remove "+p.name}><Trash2 size={13}/></button></div><b>{p.name}</b><small>{p.pins.map(x=>x.label).join(" · ")}</small><p>{p.note}</p><details><summary>View pinout <ChevronDown size={11}/></summary><div className="eng-pinout">{p.pins.map(q=><span key={q.id}><i className={"pin-dot "+q.kind}/>{q.label}{q.voltage?" · "+q.voltage+"V":""}</span>)}</div></details></article>)}</div></>}</div>
    <div className="eng-connect"><div className="eng-connect-title"><Cable size={15}/> Pin-to-pin connections</div><div className="eng-connect-row"><select value={from} onChange={e=>setFrom(e.target.value)}><option value="">From component pin…</option>{pinOptions.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select><span>→</span><select value={to} onChange={e=>setTo(e.target.value)}><option value="">To component pin…</option>{pinOptions.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select><button onClick={connect} disabled={pinOptions.length<2}>Connect</button></div>{wires.length===0?<p className="eng-muted">No wires yet. Choose two pins to draw a virtual wire.</p>:<div className="eng-wire-list">{wires.map(w=><div key={w.id}><span>{w.from}</span><b>↔</b><span>{w.to}</span><button onClick={()=>setWires(old=>old.filter(x=>x.id!==w.id))} aria-label="Remove wire">×</button></div>)}</div>}
    <div className={"eng-safety "+(issues.length?"has-issues":"")}><ShieldCheck size={15}/><span>{issues.length?issues.map(x=>x.message).join(" "):"Pin compatibility checks: ground, power, voltage mismatch and output conflicts are screened. This is an educational rule checker, not a circuit solver."}</span></div>
    <div className="eng-circuit-check"><button onClick={()=>setNotice(issues.length?issues.map(x=>x.message).join(" "):wires.length?"No basic pin-rule conflicts found. Check component datasheets and current ratings before hardware assembly.":"No connections to inspect yet.")}><CircuitBoard size={14}/> Run circuit check</button><span>{wires.length} WIRES · {issues.length} WARNINGS</span></div></div>
   </section>
   <section className="eng-panel eng-simulator"><div className="eng-panel-head"><div><small>03 / LIVE VIRTUAL TEST</small><h2>Smart tractor simulator</h2></div><span className={running?"eng-live":"eng-idle"}>{running?"● RUNNING":"● STANDBY"}</span></div>
    <div className="eng-scene"><div className="eng-scene-grid"/><div className={"eng-tractor "+(running&&!obstacle?"moving":"")+(steering==="LEFT"?" turn-left":steering==="RIGHT"?" turn-right":"")}><div className="tractor-shadow"/><div className="tractor-body"><div className="tractor-hood"/><div className="tractor-seat"/><div className="tractor-cabin"><span>PA</span></div><div className="tractor-engine">ESP32</div><div className="tractor-front-wheel left"/><div className="tractor-front-wheel right"/><div className="tractor-rear-wheel left"/><div className="tractor-rear-wheel right"/></div></div>{obstacle&&<div className="eng-obstacle">▰ OBSTACLE</div>}<div className="eng-scene-caption">VIRTUAL AGRICULTURAL TRACTOR · 4WD CONCEPT</div></div>
    <div className="eng-drive"><div className="eng-drive-row"><button onClick={start} disabled={running||!ready||obstacle||issues.length>0}><Play size={14}/> Start simulation</button><button className="eng-stop" onClick={stop}><Square size={13}/> Emergency stop</button></div><div className="eng-direction"><button onClick={()=>{if(running&&!obstacle){setDirection("FORWARD");setNotice("Moving forward.");}else setNotice("Start the rover first.");}}>↑ Forward</button><div><button onClick={()=>steer("LEFT")}>← Left</button><button onClick={stop}>■ Stop</button><button onClick={()=>steer("RIGHT")}>Right →</button></div><button onClick={()=>{if(running&&!obstacle){setDirection("REVERSE");setNotice("Moving in reverse.");}else setNotice("Start the rover first.");}}>↓ Reverse</button></div><div className="eng-drive-state"><span>DRIVE<b>{direction}</b></span><span>STEERING<b>{steering}</b></span><span>SPEED<b>{Math.round(speed*100)}%</b></span></div></div>
    <div className="eng-sensor-grid"><div className="eng-reading"><span>ULTRASONIC DISTANCE</span><b>{obstacle?12:distance} <small>cm</small></b><input type="range" min="5" max="200" value={distance} onChange={e=>setDistance(Number(e.target.value))}/></div><div className="eng-reading"><span>SOIL MOISTURE</span><b>{moisture}<small>%</small></b><input type="range" min="0" max="100" value={moisture} onChange={e=>setMoisture(Number(e.target.value))}/></div><div className="eng-reading"><span>TEMPERATURE</span><b>{temperature}<small>°C</small></b><input type="range" min="10" max="45" value={temperature} onChange={e=>setTemperature(Number(e.target.value))}/></div><div className="eng-reading"><span>BATTERY</span><b><Battery size={15}/> {battery.toFixed(1)}<small>V</small></b><div className="eng-battery-track"><i style={{width:Math.max(0,Math.min(100,battery/12.6*100))+"%"}}/></div></div></div>
    <label className="eng-obstacle-toggle"><input type="checkbox" checked={obstacle} onChange={e=>{setObstacle(e.target.checked);if(e.target.checked){setRunning(false);setDirection("STOP");setSpeed(0);setNotice("Obstacle detected. Safety stop activated.");}else setNotice("Obstacle cleared. Restart the simulation when ready.");}}/><span><b>Insert obstacle in front of tractor</b><small>Tests the virtual emergency-stop response.</small></span><span className="eng-toggle">{obstacle?"ON":"OFF"}</span></label><div className="eng-notice"><CircleAlert size={15}/>{notice}</div>
   </section>
  </div>
  <section className="eng-panel eng-logic-lab">
   <div className="eng-panel-head"><div><small>04 / EMBEDDED LOGIC PLAYGROUND</small><h2>ESP32 GPIO & motor driver lab</h2></div><span className="eng-beta">SAFE COMMAND SUBSET</span></div>
   <p className="eng-muted">Edit the example and run supported output statements. This is a small educational interpreter, not a full Arduino compiler or ESP32 emulator.</p>
   <div className="eng-logic-grid">
    <div className="eng-code-panel"><div className="eng-code-head"><span><Cpu size={14}/> main.ino</span><button onClick={()=>{setSketch(starterSketch);setSketchStatus("Starter sketch restored.");}}>Restore example</button></div><textarea spellCheck={false} aria-label="Arduino-style sketch editor" value={sketch} onChange={e=>setSketch(e.target.value)}/><div className="eng-code-actions"><button onClick={runSketch}><Play size={13}/> Run supported sketch</button><span>digitalWrite · analogWrite</span></div></div>
    <div className="eng-gpio-panel"><div className="eng-connect-title"><Zap size={15}/> GPIO output monitor</div>{[18,19,21,22].map(pinNumber=><div className="eng-gpio-row" key={pinNumber}><b>GPIO {pinNumber}</b><span>{gpio[pinNumber]??0}</span>{pinNumber===21?<input aria-label="GPIO 21 PWM" type="range" min="0" max="255" value={gpio[21]??0} onChange={e=>setGpioPin(21,Number(e.target.value))}/>:<button className={(gpio[pinNumber]??0)?"gpio-high":""} onClick={()=>setGpioPin(pinNumber,(gpio[pinNumber]??0)?0:1)}>{(gpio[pinNumber]??0)?"HIGH":"LOW"}</button>}</div>)}<div className="eng-motor-state"><span>H-BRIDGE OUTPUT</span><b>{motorMode}</b><div className="eng-pwm-track"><i style={{width:(motorPwm/255*100)+"%"}}/></div><small>PWM throttle: {motorPwm}/255 · {Math.round(motorPwm/255*100)}%</small></div></div>
   </div>
   <div className="eng-logic-status"><Activity size={15}/><span>{sketchStatus}</span></div>
   {sketchLogs.length>0&&<div className="eng-sketch-logs"><b>Execution output</b>{sketchLogs.map((line,i)=><span key={i}>{line}</span>)}</div>}
   <div className="eng-motor-truth"><b>L298N-style direction truth table (simplified)</b><div><span>IN1</span><span>IN2</span><span>Result</span></div><div><span>LOW</span><span>LOW</span><span>Coast / stop</span></div><div><span>HIGH</span><span>LOW</span><span>Forward</span></div><div><span>LOW</span><span>HIGH</span><span>Reverse</span></div><div><span>HIGH</span><span>HIGH</span><span>Brake* </span></div><small>*Driver module behaviour depends on board wiring and datasheet. PWM and current limits are not electrically modelled here.</small></div>
  </section>
  <section className="eng-checklist"><div><small>04 / PRE-FLIGHT CHECK</small><h2>Build requirements</h2><p>Basic drive modules are required to enable the virtual tractor. Real-world voltage, current and mechanical checks are still essential.</p></div><div className="eng-requirements">{requirements.map((r,i)=>{const ok=i===0?parts.some(p=>["esp32","uno"].includes(p.id)):parts.some(p=>p.id===["","driver","battery","motor"][i]);return <span className={ok?"ok":""} key={r}>{ok?<CheckCircle2 size={15}/>:<CircleAlert size={15}/>} {r}</span>})}</div><div className="eng-check-result">{ready?"Required virtual drive components detected. "+(issues.length?"Resolve wiring warnings to run.":""):"Add the missing drive components to enable Start."}</div></section>
  <footer className="eng-footer">PRANESH AI · ENGINEERING LAB <span>EDUCATIONAL SIMULATION — NOT A HARDWARE VALIDATION TOOL</span></footer>
 </main>;
}
